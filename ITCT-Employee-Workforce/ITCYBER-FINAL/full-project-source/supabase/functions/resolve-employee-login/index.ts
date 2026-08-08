import { createClient } from 'npm:@supabase/supabase-js@2.55.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { employeeId, password } = await req.json()
    if (!employeeId || !password) throw new Error('Invalid employee ID or password')

    const url = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const admin = createClient(url, serviceKey, { db: { schema: 'workforce' }, auth: { persistSession: false, autoRefreshToken: false } })
    const { data: employee } = await admin
      .from('employees')
      .select('company_email, account_status')
      .eq('employee_id', String(employeeId).trim().toUpperCase())
      .single()

    if (!employee || !['active', 'on_leave'].includes(employee.account_status)) throw new Error('Invalid employee ID or password')
    const authClient = createClient(url, anonKey, { db: { schema: 'workforce' }, auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await authClient.auth.signInWithPassword({ email: employee.company_email, password: String(password) })
    if (error || !data.session) throw new Error('Invalid employee ID or password')

    return new Response(JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid employee ID or password' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
