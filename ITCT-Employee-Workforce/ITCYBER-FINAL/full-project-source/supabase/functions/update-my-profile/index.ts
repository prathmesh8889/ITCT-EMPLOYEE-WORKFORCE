import { createClient } from 'npm:@supabase/supabase-js@2.55.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const authHeader = req.headers.get('Authorization') || ''
    if (!authHeader.startsWith('Bearer ')) throw new Error('Missing authorization token')

    const userClient = createClient(url, anonKey, { db: { schema: 'workforce' }, global: { headers: { Authorization: authHeader } } })
    const { data: authData, error: authError } = await userClient.auth.getUser()
    if (authError || !authData.user) throw new Error('Invalid session')

    const body = await req.json()
    const safePayload = {
      personal_email: body.personal_email || null,
      mobile_number: body.mobile_number || null,
      work_location: body.work_location || null,
      work_mode: body.work_mode || 'Office',
      skills: Array.isArray(body.skills) ? body.skills : [],
      current_address: body.current_address || null,
      updated_at: new Date().toISOString(),
    }
    const admin = createClient(url, serviceKey, { db: { schema: 'workforce' }, auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await admin.from('employees').update(safePayload).eq('auth_user_id', authData.user.id).select('*').single()
    if (error) throw error
    await admin.from('audit_logs').insert({ actor_user_id: authData.user.id, actor_employee_id: data.id, actor: data.full_name, action: 'employee.profile_updated', entity_type: 'employee', entity_id: data.id, new_value: safePayload, user_agent: req.headers.get('user-agent') })
    return new Response(JSON.stringify({ employee: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unable to update profile' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
