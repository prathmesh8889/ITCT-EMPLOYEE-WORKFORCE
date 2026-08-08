import { createClient } from 'npm:@supabase/supabase-js@2.55.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY')!
    if (!anonKey || !serviceKey) throw new Error('Supabase server keys are not configured')
    const authHeader = req.headers.get('Authorization') || ''
    if (!authHeader.startsWith('Bearer ')) throw new Error('Missing authorization token')

    const userClient = createClient(url, anonKey, { db: { schema: 'workforce' }, global: { headers: { Authorization: authHeader } } })
    const { data: authData, error: authError } = await userClient.auth.getUser()
    if (authError || !authData.user) throw new Error('Invalid session')

    const admin = createClient(url, serviceKey, { db: { schema: 'workforce' }, auth: { persistSession: false, autoRefreshToken: false } })
    const { data: actor, error: actorError } = await admin
      .from('employees')
      .select('id, role_id, account_status, roles!inner(code)')
      .eq('auth_user_id', authData.user.id)
      .single()
    if (actorError || !actor) throw new Error('Employee profile not found')
    const roleRelation = actor.roles as { code?: string } | Array<{ code?: string }> | null
    const roleCode = Array.isArray(roleRelation) ? roleRelation[0]?.code : roleRelation?.code
    const { data: permissionGrant } = await admin
      .from('role_permissions')
      .select('permissions!inner(permission)')
      .eq('role_id', actor.role_id)
      .eq('permissions.permission', 'employees.manage')
      .maybeSingle()
    const canManageEmployees = ['super_admin', 'hr_admin'].includes(roleCode) || Boolean(permissionGrant)
    if (!canManageEmployees || !['active', 'on_leave'].includes(actor.account_status)) throw new Error('Not authorized')

    const body = await req.json()
    for (const field of ['full_name', 'company_email', 'password', 'joining_date', 'department_id', 'designation_id', 'role_id']) {
      if (!body[field]) throw new Error(`${field} is required`)
    }
    if (String(body.password).length < 8) throw new Error('Temporary password must be at least 8 characters')

    const { data: createdAuth, error: createAuthError } = await admin.auth.admin.createUser({
      email: String(body.company_email).trim().toLowerCase(),
      password: String(body.password),
      email_confirm: true,
      user_metadata: { full_name: body.full_name },
    })
    if (createAuthError || !createdAuth.user) throw createAuthError || new Error('Unable to create auth user')

    let employeeId = String(body.employee_id || '').trim().toUpperCase()
    if (!employeeId) {
      const { data: designation } = await admin.from('designations').select('prefix').eq('id', body.designation_id).maybeSingle()
      const prefix = String(designation?.prefix || 'EMP').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'EMP'
      for (let attempt = 0; attempt < 20; attempt++) {
        const candidate = `${prefix}-${String(Date.now()).slice(-5)}${attempt ? String(attempt).padStart(2,'0') : ''}`
        const { data: existing } = await admin.from('employees').select('id').eq('employee_id', candidate).maybeSingle()
        if (!existing) { employeeId = candidate; break }
      }
      if (!employeeId) employeeId = `EMP-${crypto.randomUUID().slice(0,8).toUpperCase()}`
    }

    const payload = {
      auth_user_id: createdAuth.user.id,
      employee_id: employeeId,
      full_name: body.full_name,
      personal_email: body.personal_email || null,
      company_email: String(body.company_email).trim().toLowerCase(),
      mobile_number: body.mobile_number || null,
      alternative_mobile_number: body.alternative_mobile_number || null,
      emergency_contact_name: body.emergency_contact_name || null,
      emergency_contact_number: body.emergency_contact_number || null,
      date_of_birth: body.date_of_birth || null,
      gender: body.gender || null,
      current_address: body.current_address || null,
      permanent_address: body.permanent_address || null,
      joining_date: body.joining_date,
      department_id: body.department_id,
      designation_id: body.designation_id,
      role_id: body.role_id,
      reporting_manager_id: body.reporting_manager_id || null,
      employment_type: body.employment_type || 'Full Time',
      work_location: body.work_location || null,
      work_mode: body.work_mode || 'Office',
      shift_id: body.shift_id || null,
      skills: String(body.skills || '').split(',').map((item: string) => item.trim()).filter(Boolean),
      experience: body.experience || null,
      education: body.education || null,
      notes: body.notes || null,
      account_status: 'active',
      created_by: actor.id,
    }

    const { data: employee, error: insertError } = await admin.from('employees').insert(payload).select('*').single()
    if (insertError) {
      await admin.auth.admin.deleteUser(createdAuth.user.id)
      throw insertError
    }

    await admin.from('audit_logs').insert({
      actor_user_id: authData.user.id,
      actor_employee_id: actor.id,
      actor: authData.user.email,
      action: 'employee.created',
      entity_type: 'employee',
      entity_id: employee.id,
      new_value: { employee_id: employee.employee_id, company_email: employee.company_email },
      user_agent: req.headers.get('user-agent'),
    })

    return new Response(JSON.stringify({ employee }), { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
