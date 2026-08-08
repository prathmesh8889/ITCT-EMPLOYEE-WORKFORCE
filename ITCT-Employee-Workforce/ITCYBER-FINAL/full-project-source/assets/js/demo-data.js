const date = (offset = 0) => {
  const value = new Date()
  value.setDate(value.getDate() + offset)
  return value.toISOString().slice(0, 10)
}

const dateTime = (offsetHours = 0) => {
  const value = new Date()
  value.setHours(value.getHours() + offsetHours)
  return value.toISOString()
}

export const DEMO_ACCOUNTS = [
  { identifier: 'admin@itcyber.in', password: 'Admin@123', employeeId: 'emp-admin' },
  { identifier: 'hr@itcyber.in', password: 'Hr@12345', employeeId: 'emp-hr' },
  { identifier: 'manager@itcyber.in', password: 'Manager@123', employeeId: 'emp-manager' },
  { identifier: 'employee@itcyber.in', password: 'Employee@123', employeeId: 'emp-employee' },
  { identifier: 'ITC-BDE-001', password: 'Employee@123', employeeId: 'emp-employee' }
]

export function createDemoDatabase() {
  return {
    private_messages: [
      { id: 'msg-demo-1', thread_id: 'thr-demo-1', sender_employee_id: 'emp-employee', sender_name: 'Aarav Patil', recipient_employee_id: 'emp-hr', recipient_name: 'Ananya Sharma', subject: 'Leave balance query', message: 'Hello ma\'am, could you please confirm my remaining casual leave balance for this quarter? I am planning two days off next month.', priority: 'normal', is_read: false, created_at: new Date(Date.now() - 3600e3).toISOString() },
      { id: 'msg-demo-2', thread_id: 'thr-demo-2', sender_employee_id: 'emp-employee', sender_name: 'Aarav Patil', recipient_employee_id: 'emp-admin', recipient_name: 'Prathmesh Dake', subject: 'Laptop replacement request', message: 'Sir, my assigned laptop is overheating during client demos. Requesting a replacement or a service check.', priority: 'high', is_read: false, created_at: new Date(Date.now() - 7200e3).toISOString() },
      { id: 'msg-demo-3', thread_id: 'thr-demo-2', sender_employee_id: 'emp-admin', sender_name: 'Prathmesh Dake', recipient_employee_id: 'emp-employee', recipient_name: 'Aarav Patil', subject: 'Re: Laptop replacement request', message: 'Noted. Please raise an asset ticket and IT will collect it tomorrow morning. A spare unit will be issued the same day.', priority: 'normal', is_read: true, created_at: new Date(Date.now() - 5400e3).toISOString() }
    ],
    employees: [
      { id: 'emp-admin', employee_id: 'ITC-ADM-001', full_name: 'Prathmesh Dake', company_email: 'admin@itcyber.in', department_id: 'dept-management', department_name: 'Management', designation_id: 'des-admin', designation_name: 'Super Admin', role_id: 'role-1', role: 'super_admin', status: 'active', joining_date: '2026-01-01', work_location: 'Yavatmal', work_mode: 'Hybrid', shift_name: 'General Shift', mobile_number: '', current_address: '', skills: ['Operations', 'AI Automation', 'Web Development'], permissions: ['*'] },
      { id: 'emp-hr', employee_id: 'ITC-HR-001', full_name: 'Ananya Sharma', company_email: 'hr@itcyber.in', department_id: 'dept-hr', department_name: 'Human Resources', designation_id: 'des-hr', designation_name: 'HR Admin', role_id: 'role-2', role: 'hr_admin', status: 'active', reporting_manager_id: 'emp-admin', joining_date: '2026-02-01', work_location: 'Yavatmal', work_mode: 'Office', shift_name: 'General Shift', skills: ['Recruitment', 'HR Operations'], permissions: ['employees.manage', 'attendance.manage', 'leave.manage', 'documents.manage'] },
      { id: 'emp-manager', employee_id: 'ITC-SM-001', full_name: 'Rahul Deshmukh', company_email: 'manager@itcyber.in', department_id: 'dept-sales', department_name: 'Sales', designation_id: 'des-manager', designation_name: 'Sales Manager', role_id: 'role-3', role: 'department_manager', status: 'active', reporting_manager_id: 'emp-admin', joining_date: '2026-02-15', work_location: 'Yavatmal', work_mode: 'Hybrid', shift_name: 'General Shift', skills: ['Sales', 'Negotiation', 'CRM'], permissions: ['team.view', 'tasks.assign', 'reports.review', 'leave.manage'] },
      { id: 'emp-employee', employee_id: 'ITC-BDE-001', full_name: 'Aarav Patil', company_email: 'employee@itcyber.in', personal_email: 'aarav@example.com', mobile_number: '9876543210', current_address: 'Yavatmal, Maharashtra', department_id: 'dept-sales', department_name: 'Sales', designation_id: 'des-bde', designation_name: 'Business Development Executive', role_id: 'role-5', role: 'employee', status: 'active', reporting_manager_id: 'emp-manager', joining_date: '2026-03-01', work_location: 'Remote', work_mode: 'Work From Home', shift_name: 'General Shift', skills: ['Lead Follow-up', 'Proposal Writing'], permissions: ['attendance.self', 'tasks.self', 'reports.self', 'leave.self'] },
      { id: 'emp-lge', employee_id: 'ITC-LGE-001', full_name: 'Sneha Wankhede', company_email: 'sneha@itcyber.in', department_id: 'dept-leadgen', department_name: 'Lead Generation', designation_id: 'des-lge', designation_name: 'Lead Generation Executive', role_id: 'role-5', role: 'employee', status: 'active', reporting_manager_id: 'emp-manager', joining_date: '2026-04-01', work_location: 'Yavatmal', work_mode: 'Office', shift_name: 'General Shift', skills: ['Google Maps Research', 'Lead Verification'], permissions: [] },
      { id: 'emp-dev', employee_id: 'ITC-DEV-001', full_name: 'Rohan Kale', company_email: 'rohan@itcyber.in', department_id: 'dept-dev', department_name: 'Development', designation_id: 'des-dev', designation_name: 'Frontend Developer', role_id: 'role-5', role: 'employee', status: 'active', reporting_manager_id: 'emp-admin', joining_date: '2026-05-01', work_location: 'Remote', work_mode: 'Work From Home', shift_name: 'Developer Shift', skills: ['HTML', 'CSS', 'JavaScript'], permissions: [] }
    ],
    attendance: [
      { id: 'att-1', employee_id: 'emp-employee', employee_name: 'Aarav Patil', attendance_date: date(-1), clock_in_at: `${date(-1)}T09:35:00+05:30`, clock_out_at: `${date(-1)}T18:20:00+05:30`, break_minutes: 35, total_minutes: 525, net_minutes: 490, status: 'Present', work_mode: 'Work From Home', late_minutes: 5, overtime_minutes: 10, approval_status: 'Approved' },
      { id: 'att-2', employee_id: 'emp-lge', employee_name: 'Sneha Wankhede', attendance_date: date(0), clock_in_at: `${date(0)}T09:28:00+05:30`, clock_out_at: null, break_minutes: 0, total_minutes: 0, net_minutes: 0, status: 'Present', work_mode: 'Office', late_minutes: 0, overtime_minutes: 0, approval_status: 'Approved' }
    ],
    attendance_corrections: [],
    tasks: [
      { id: 'task-1', task_code: 'TSK-1001', title: 'Prepare proposal for qualified restaurant lead', description: 'Research the business, prepare website and WhatsApp automation proposal, then schedule follow-up.', department_id: 'dept-sales', department_name: 'Sales', project_id: 'project-2', project_name: 'Local Business Outreach', client_name: 'Demo Restaurant', assigned_by: 'emp-manager', assigned_by_name: 'Rahul Deshmukh', assigned_to: 'emp-employee', assigned_to_name: 'Aarav Patil', priority: 'high', status: 'in_progress', start_date: date(-1), due_date: date(1), estimated_hours: 4, actual_hours: 2, progress: 55, labels: ['proposal', 'lead'], checklist: [], reference_links: [], approval_required: true, created_at: dateTime(-26), updated_at: dateTime(-2) },
      { id: 'task-2', task_code: 'TSK-1002', title: 'Verify 25 Yavatmal business leads', description: 'Check phone, website quality, Google rating and active social profiles.', department_id: 'dept-leadgen', department_name: 'Lead Generation', project_id: 'project-2', project_name: 'Lead Agent', client_name: 'Internal', assigned_by: 'emp-manager', assigned_by_name: 'Rahul Deshmukh', assigned_to: 'emp-lge', assigned_to_name: 'Sneha Wankhede', priority: 'urgent', status: 'under_review', start_date: date(-2), due_date: date(0), estimated_hours: 7, actual_hours: 6, progress: 100, labels: ['research'], checklist: [], reference_links: [], approval_required: true, created_at: dateTime(-50), updated_at: dateTime(-1) },
      { id: 'task-3', task_code: 'TSK-1003', title: 'Build responsive attendance dashboard', description: 'Implement attendance cards, history table and mobile clock controls.', department_id: 'dept-dev', department_name: 'Development', project_id: 'project-1', project_name: 'Workforce OS', client_name: 'Internal', assigned_by: 'emp-admin', assigned_by_name: 'Prathmesh Dake', assigned_to: 'emp-dev', assigned_to_name: 'Rohan Kale', priority: 'high', status: 'in_progress', start_date: date(-3), due_date: date(3), estimated_hours: 12, actual_hours: 7, progress: 65, labels: ['frontend', 'attendance'], checklist: [], reference_links: [], approval_required: true, created_at: dateTime(-74), updated_at: dateTime(-3) }
    ],
    reports: [
      { id: 'report-1', employee_id: 'emp-employee', employee_name: 'Aarav Patil', department_name: 'Sales', report_date: date(-1), project_name: 'Local Business Outreach', task_ids: ['task-1'], work_completed: 'Contacted prospects and prepared initial proposal notes.', pending_work: 'Send final proposal to two prospects.', work_in_progress: 'Restaurant automation proposal', blockers: 'Waiting for pricing confirmation.', support_required: 'Final package pricing', tomorrow_plan: 'Complete follow-ups and book two meetings.', productive_hours: 6.5, additional_comments: '', external_links: [], department_data: { leads_contacted: 22, calls_completed: 15, whatsapp_messages_sent: 18, meetings_booked: 2 }, status: 'approved', manager_comment: 'Good progress. Improve proposal turnaround time.', quality_rating: 4, productivity_rating: 4, created_at: dateTime(-22), updated_at: dateTime(-20) },
      { id: 'report-2', employee_id: 'emp-lge', employee_name: 'Sneha Wankhede', department_name: 'Lead Generation', report_date: date(0), project_name: 'Lead Agent', task_ids: ['task-2'], work_completed: 'Researched and verified 25 businesses.', pending_work: 'Final duplicate check.', work_in_progress: 'Lead sheet cleanup', blockers: '', support_required: '', tomorrow_plan: 'Start next location batch.', productive_hours: 7, additional_comments: '', external_links: [], department_data: { businesses_researched: 30, leads_collected: 25, qualified_leads: 18, duplicate_leads: 3 }, status: 'submitted', created_at: dateTime(-2), updated_at: dateTime(-2) }
    ],
    report_attachments: [],
    leave_requests: [
      { id: 'leave-1', employee_id: 'emp-employee', employee_name: 'Aarav Patil', leave_type: 'Casual Leave', start_date: date(5), end_date: date(5), number_of_days: 1, reason: 'Personal work', contact_during_leave: '9876543210', handover_details: 'Follow-up list shared with manager.', backup_employee: '', status: 'submitted', created_at: dateTime(-4) }
    ],
    projects: [
      { id: 'prj-demo-1', project_code: 'PRJ-0000001', project_name: 'ITCyber Website Revamp', client_name: 'Sharma Textiles', project_manager_id: 'emp-admin', project_manager_name: 'Prathmesh Dake', assigned_employee_id: 'emp-employee', department_name: 'Sales', start_date: new Date(Date.now()-10*864e5).toISOString().slice(0,10), target_delivery_date: new Date(Date.now()+5*864e5).toISOString().slice(0,10), status: 'Development', priority: 'High', description: 'Rebuild the corporate website on a CMS with a blog and lead capture.', scope: '5 pages, blog, contact form, SEO basics, 2 revision rounds.', employee_started_at: new Date(Date.now()-6*864e5).toISOString(), employee_completed_at: null, demo_link: 'https://staging.example.com', git_repository: 'github.com/itcyber/sharma-web', created_at: new Date(Date.now()-12*864e5).toISOString() },
      { id: 'prj-demo-2', project_code: 'PRJ-0000002', project_name: 'Inventory Dashboard', client_name: 'Patil Traders', project_manager_id: 'emp-admin', project_manager_name: 'Prathmesh Dake', assigned_employee_id: 'emp-employee', department_name: 'Sales', start_date: new Date(Date.now()-40*864e5).toISOString().slice(0,10), target_delivery_date: new Date(Date.now()-3*864e5).toISOString().slice(0,10), status: 'Planning', priority: 'Urgent', description: 'Live stock dashboard with realtime charts and CSV export.', scope: 'Realtime charts, CSV export, role-based access.', employee_started_at: null, employee_completed_at: null, created_at: new Date(Date.now()-42*864e5).toISOString() },

      { id: 'project-1', project_code: 'PRJ-001', project_name: 'ITCYBER Workforce OS', client_name: 'Internal', project_manager_id: 'emp-admin', project_manager_name: 'Prathmesh Dake', department_name: 'Development', team_member_ids: ['emp-admin', 'emp-dev'], start_date: date(-30), target_delivery_date: date(14), status: 'Development', priority: 'High', description: 'Employee operations platform for ITCYBER.', scope: 'Attendance, tasks, daily reporting, HR and admin operations.', payment_status: 'Internal', git_repository: '', created_at: dateTime(-720) },
      { id: 'project-2', project_code: 'PRJ-002', project_name: 'Local Business Outreach', client_name: 'Internal Sales', project_manager_id: 'emp-manager', project_manager_name: 'Rahul Deshmukh', department_name: 'Sales', team_member_ids: ['emp-manager', 'emp-employee', 'emp-lge'], start_date: date(-14), target_delivery_date: date(30), status: 'Development', priority: 'High', description: 'Qualified lead outreach and conversion campaign.', scope: 'Lead research, proposal creation, follow-up and meetings.', payment_status: 'Internal', created_at: dateTime(-336) }
    ],
    announcements: [
      { id: 'ann-1', title: 'Daily reporting reminder', message: 'Please submit your daily report before signing out.', category: 'Operations', priority: 'high', audience: 'All Employees', publish_date: date(0), expiry_date: date(10), created_by_name: 'Prathmesh Dake', read_confirmation_required: false, read_by: [] },
      { id: 'ann-2', title: 'Independence Day holiday', message: 'The office will remain closed on 15 August.', category: 'Holiday', priority: 'normal', audience: 'All Employees', publish_date: date(-2), expiry_date: '2026-08-16', created_by_name: 'Ananya Sharma', read_confirmation_required: false, read_by: [] }
    ],
    notifications: [
      { id: 'not-1', employee_id: 'emp-employee', type: 'task', title: 'Task due soon', message: 'TSK-1001 is due tomorrow.', link: '/tasks', is_read: false, created_at: dateTime(-1) },
      { id: 'not-2', employee_id: 'emp-employee', type: 'report', title: 'Report approved', message: 'Yesterday’s daily report was approved.', link: '/reports', is_read: true, created_at: dateTime(-18) }
    ],
    departments: [
      { id: 'dept-management', name: 'Management', code: 'MGT', manager_employee_id: 'emp-admin', manager: 'Prathmesh Dake', status: 'Active' },
      { id: 'dept-hr', name: 'Human Resources', code: 'HR', manager_employee_id: 'emp-hr', manager: 'Ananya Sharma', status: 'Active' },
      { id: 'dept-sales', name: 'Sales', code: 'SAL', manager_employee_id: 'emp-manager', manager: 'Rahul Deshmukh', status: 'Active' },
      { id: 'dept-leadgen', name: 'Lead Generation', code: 'LGE', manager_employee_id: 'emp-manager', manager: 'Rahul Deshmukh', status: 'Active' },
      { id: 'dept-dev', name: 'Development', code: 'DEV', manager_employee_id: 'emp-admin', manager: 'Prathmesh Dake', status: 'Active' },
      { id: 'dept-ai', name: 'AI Automation', code: 'AIA', manager_employee_id: 'emp-admin', manager: 'Prathmesh Dake', status: 'Active' }
    ],
    designations: [
      { id: 'des-admin', title: 'Super Admin', department_id: 'dept-management', department: 'Management', prefix: 'ADM', status: 'Active' },
      { id: 'des-hr', title: 'HR Admin', department_id: 'dept-hr', department: 'Human Resources', prefix: 'HR', status: 'Active' },
      { id: 'des-manager', title: 'Sales Manager', department_id: 'dept-sales', department: 'Sales', prefix: 'SM', status: 'Active' },
      { id: 'des-bde', title: 'Business Development Executive', department_id: 'dept-sales', department: 'Sales', prefix: 'BDE', status: 'Active' },
      { id: 'des-lge', title: 'Lead Generation Executive', department_id: 'dept-leadgen', department: 'Lead Generation', prefix: 'LGE', status: 'Active' },
      { id: 'des-dev', title: 'Frontend Developer', department_id: 'dept-dev', department: 'Development', prefix: 'DEV', status: 'Active' }
    ],
    roles: [
      { id: 'role-1', name: 'Super Admin', code: 'super_admin', users: 1, configurable: false },
      { id: 'role-2', name: 'HR Admin', code: 'hr_admin', users: 1, configurable: true },
      { id: 'role-3', name: 'Department Manager', code: 'department_manager', users: 1, configurable: true },
      { id: 'role-4', name: 'Team Leader', code: 'team_leader', users: 0, configurable: true },
      { id: 'role-5', name: 'Employee', code: 'employee', users: 3, configurable: true }
    ],
    permissions: [
      { id: 'perm-1', module: 'Employees', permission: 'employees.manage', description: 'Create, update and deactivate employees' },
      { id: 'perm-2', module: 'Tasks', permission: 'tasks.assign', description: 'Create and assign tasks' },
      { id: 'perm-3', module: 'Reports', permission: 'reports.review', description: 'Review and approve daily reports' },
      { id: 'perm-4', module: 'Attendance', permission: 'attendance.manage', description: 'Manage attendance and corrections' },
      { id: 'perm-5', module: 'Leave', permission: 'leave.manage', description: 'Manage leave requests and balances' },
      { id: 'perm-6', module: 'Documents', permission: 'documents.manage', description: 'Manage company and employee documents' }
    ],
    role_permissions: [
      { id: 'rp-1', role_id: 'role-1', permission_id: 'perm-1' }, { id: 'rp-2', role_id: 'role-1', permission_id: 'perm-2' },
      { id: 'rp-3', role_id: 'role-1', permission_id: 'perm-3' }, { id: 'rp-4', role_id: 'role-1', permission_id: 'perm-4' },
      { id: 'rp-5', role_id: 'role-1', permission_id: 'perm-5' }, { id: 'rp-6', role_id: 'role-1', permission_id: 'perm-6' },
      { id: 'rp-7', role_id: 'role-2', permission_id: 'perm-1' }, { id: 'rp-8', role_id: 'role-2', permission_id: 'perm-4' },
      { id: 'rp-9', role_id: 'role-2', permission_id: 'perm-5' }, { id: 'rp-10', role_id: 'role-2', permission_id: 'perm-6' },
      { id: 'rp-11', role_id: 'role-3', permission_id: 'perm-2' }, { id: 'rp-12', role_id: 'role-3', permission_id: 'perm-3' },
      { id: 'rp-13', role_id: 'role-3', permission_id: 'perm-5' }
    ],
    shifts: [
      { id: 'shift-1', name: 'General Shift', start_time: '09:30', end_time: '18:30', grace_minutes: 15, min_hours: 8 },
      { id: 'shift-2', name: 'Developer Shift', start_time: '10:00', end_time: '19:00', grace_minutes: 15, min_hours: 8 }
    ],
    holidays: [
      { id: 'holiday-1', name: 'Independence Day', date: '2026-08-15', type: 'National Holiday' },
      { id: 'holiday-2', name: 'Diwali', date: '2026-11-08', type: 'Company Holiday' }
    ],
    assets: [
      { id: 'asset-1', asset_id: 'AST-LAP-001', type: 'Laptop', name: 'Dell Latitude', assigned_employee_id: 'emp-dev', assigned_to: 'Rohan Kale', condition: 'Good', status: 'Assigned' },
      { id: 'asset-2', asset_id: 'AST-ACC-001', type: 'GitHub Access', name: 'ITCYBER Organization', assigned_employee_id: 'emp-dev', assigned_to: 'Rohan Kale', condition: 'Active', status: 'Assigned' }
    ],
    onboarding: [{ id: 'onb-1', employee_id: 'emp-dev', employee: 'Rohan Kale', completion: 80, pending: 'NDA, Security training', status: 'In Progress' }],
    offboarding: [],
    documents: [
      { id: 'doc-1', title: 'Employee Handbook', category: 'HR Policy', visibility: 'All Employees', updated_at: date(-5), status: 'Published' },
      { id: 'doc-2', title: 'Development SOP', category: 'SOP', visibility: 'Development', updated_at: date(-3), status: 'Published' }
    ],
    training: [
      { id: 'training-1', title: 'Workforce OS Onboarding', department: 'All', department_id: null, due_date: date(7), progress: '60%', status: 'Assigned' },
      { id: 'training-2', title: 'Sales Proposal Training', department: 'Sales', department_id: 'dept-sales', due_date: date(10), progress: '20%', status: 'Assigned' }
    ],
    audit_logs: [
      { id: 'audit-1', actor: 'Prathmesh Dake', action: 'employee.updated', entity_type: 'employee', entity_id: 'ITC-BDE-001', timestamp: dateTime(-5), ip_address: 'Demo mode' },
      { id: 'audit-2', actor: 'Ananya Sharma', action: 'leave.reviewed', entity_type: 'leave_request', entity_id: 'leave-1', timestamp: dateTime(-4), ip_address: 'Demo mode' }
    ],
    integrations: [
      { id: 'int-1', name: 'Supabase', type: 'Database & Auth', status: 'Configured', last_sync: '-' },
      { id: 'int-2', name: 'Vercel', type: 'Deployment', status: 'Ready', last_sync: '-' },
      { id: 'int-3', name: 'GitHub', type: 'Source Control', status: 'Optional', last_sync: '-' },
      { id: 'int-4', name: 'WhatsApp', type: 'Future Notification', status: 'Planned', last_sync: '-' }
    ],
    settings: [
      { id: 'setting-1', key: 'company_name', value: 'ITCYBER TECHNOLOGIES PVT LTD', group: 'Company' },
      { id: 'setting-2', key: 'office_start_time', value: '09:30', group: 'Attendance' },
      { id: 'setting-3', key: 'grace_period_minutes', value: '15', group: 'Attendance' },
      { id: 'setting-4', key: 'minimum_work_hours', value: '8', group: 'Attendance' },
      { id: 'setting-5', key: 'timezone', value: 'Asia/Kolkata', group: 'Regional' }
    ]
  }
}
