import { createClient } from 'npm:@supabase/supabase-js@2.55.0'

const jsonHeaders = { 'Content-Type': 'application/json' }

Deno.serve(async (req) => {
  try {
    const expectedSecret = Deno.env.get('CRON_SECRET')
    if (!expectedSecret || req.headers.get('x-cron-secret') !== expectedSecret) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: jsonHeaders })
    }

    const url = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const admin = createClient(url, serviceKey, { db: { schema: 'workforce' }, auth: { persistSession: false, autoRefreshToken: false } })
    const today = new Date()
    const todayKey = today.toISOString().slice(0, 10)
    const tomorrow = new Date(today)
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
    const tomorrowKey = tomorrow.toISOString().slice(0, 10)
    const probationLimit = new Date(today)
    probationLimit.setUTCDate(probationLimit.getUTCDate() + 14)
    const probationLimitKey = probationLimit.toISOString().slice(0, 10)
    const expiryLimit = new Date(today)
    expiryLimit.setUTCDate(expiryLimit.getUTCDate() + 30)
    const expiryLimitKey = expiryLimit.toISOString().slice(0, 10)

    const notifications: Array<Record<string, unknown>> = []
    const dedupe = new Set<string>()
    const add = (employeeId: string | null | undefined, type: string, title: string, message: string, link: string, metadata: Record<string, unknown>) => {
      if (!employeeId) return
      const key = `${employeeId}:${type}:${JSON.stringify(metadata)}`
      if (dedupe.has(key)) return
      dedupe.add(key)
      notifications.push({ employee_id: employeeId, type, title, message, link, metadata: { ...metadata, notification_date: todayKey } })
    }

    const { data: tasks, error: taskError } = await admin
      .from('tasks')
      .select('id, task_code, title, assigned_to, assigned_by, due_date, status')
      .lte('due_date', tomorrowKey)
      .not('status', 'in', '(completed,cancelled)')
    if (taskError) throw taskError
    for (const task of tasks || []) {
      if (task.due_date < todayKey) {
        add(task.assigned_to, 'task_overdue', 'Task overdue', `${task.task_code}: ${task.title}`, '/tasks', { task_id: task.id, due_date: task.due_date })
        add(task.assigned_by, 'team_task_overdue', 'Team task overdue', `${task.task_code}: ${task.title}`, '/team-workload', { task_id: task.id, due_date: task.due_date })
      } else if (task.due_date === todayKey) {
        add(task.assigned_to, 'task_due_today', 'Task due today', `${task.task_code}: ${task.title}`, '/tasks', { task_id: task.id, due_date: task.due_date })
      } else {
        add(task.assigned_to, 'task_due_soon', 'Task due tomorrow', `${task.task_code}: ${task.title}`, '/tasks', { task_id: task.id, due_date: task.due_date })
      }
    }

    const { data: employees, error: employeeError } = await admin
      .from('employees')
      .select('id, full_name, date_of_birth, joining_date, probation_end_date, reporting_manager_id, account_status')
      .in('account_status', ['active', 'on_leave'])
    if (employeeError) throw employeeError
    for (const employee of employees || []) {
      const birthMonthDay = employee.date_of_birth?.slice(5)
      const joiningMonthDay = employee.joining_date?.slice(5)
      const todayMonthDay = todayKey.slice(5)
      if (birthMonthDay === todayMonthDay) {
        for (const recipient of employees || []) add(recipient.id, 'employee_birthday', 'Employee birthday', `Today is ${employee.full_name}'s birthday.`, '/announcements', { employee_id: employee.id })
      }
      if (joiningMonthDay === todayMonthDay && employee.joining_date !== todayKey) {
        add(employee.id, 'work_anniversary', 'Work anniversary', 'Thank you for being part of ITCYBER.', '/profile', { employee_id: employee.id })
        add(employee.reporting_manager_id, 'team_work_anniversary', 'Team work anniversary', `${employee.full_name} has a work anniversary today.`, '/team', { employee_id: employee.id })
      }
      if (employee.probation_end_date && employee.probation_end_date >= todayKey && employee.probation_end_date <= probationLimitKey) {
        add(employee.reporting_manager_id, 'probation_ending', 'Probation ending soon', `${employee.full_name}'s probation ends on ${employee.probation_end_date}.`, '/employees', { employee_id: employee.id, probation_end_date: employee.probation_end_date })
      }
    }

    const { data: documents, error: documentError } = await admin
      .from('company_documents')
      .select('id, title, expiry_date')
      .eq('status', 'Published')
      .gte('expiry_date', todayKey)
      .lte('expiry_date', expiryLimitKey)
    if (documentError) throw documentError
    const { data: admins, error: adminError } = await admin
      .from('employees')
      .select('id, roles!inner(code)')
      .in('account_status', ['active', 'on_leave'])
      .in('roles.code', ['super_admin', 'hr_admin'])
    if (adminError) throw adminError
    for (const document of documents || []) {
      for (const recipient of admins || []) {
        add(recipient.id, 'document_expiry', 'Document expiry approaching', `${document.title} expires on ${document.expiry_date}.`, '/documents', { document_id: document.id, expiry_date: document.expiry_date })
      }
    }

    if (notifications.length > 0) {
      const { error: insertError } = await admin.from('notifications').insert(notifications)
      if (insertError) throw insertError
    }

    return new Response(JSON.stringify({ date: todayKey, created: notifications.length }), { headers: jsonHeaders })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Reminder job failed' }), { status: 500, headers: jsonHeaders })
  }
})
