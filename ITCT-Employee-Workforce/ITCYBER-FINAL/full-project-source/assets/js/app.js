import { CONFIG } from './config.js'
import { DEMO_ACCOUNTS, createDemoDatabase } from './demo-data.js'
import { createMessaging } from './messages.js'

const app = document.querySelector('#app')
const modalRoot = document.querySelector('#modal-root')
const toastRoot = document.querySelector('#toast-root')

const STORAGE_DB = 'itcyber-workforce-vanilla-db-v2'
const STORAGE_SESSION = 'itcyber-workforce-live-session-v2'
const STORAGE_DEMO_SESSION = 'itcyber-workforce-demo-session-v2'
const STORAGE_THEME = 'itcyber-workforce-theme'
const STORAGE_REMEMBER = 'itcyber-workforce-remember'

const TABLES = {
  employees: 'employees', attendance: 'attendance_records', attendance_corrections: 'attendance_corrections',
  tasks: 'tasks', reports: 'daily_reports', report_attachments: 'report_attachments', leave_requests: 'leave_requests',
  projects: 'projects', project_members: 'project_members', private_messages: 'private_messages', announcements: 'announcements', notifications: 'notifications', departments: 'departments',
  designations: 'designations', roles: 'roles', permissions: 'permissions', role_permissions: 'role_permissions', shifts: 'shifts',
  holidays: 'holidays', assets: 'assets', onboarding: 'onboarding_checklists', offboarding: 'offboarding_checklists',
  documents: 'company_documents', training: 'training_items', audit_logs: 'audit_logs', integrations: 'integrations', settings: 'company_settings'
}

const ALLOWED_FIELDS = {
  employees: ['auth_user_id','employee_id','full_name','profile_photo_url','personal_email','company_email','mobile_number','alternative_mobile_number','emergency_contact_name','emergency_contact_number','date_of_birth','gender','current_address','permanent_address','joining_date','department_id','designation_id','role_id','reporting_manager_id','team_leader_id','employment_type','work_location','work_mode','shift_id','probation_start_date','probation_end_date','confirmation_date','salary_structure_reference','skills','experience','education','notes','account_status','last_login_at','created_by','created_at','updated_at'],
  attendance: ['employee_id','attendance_date','clock_in_at','clock_out_at','break_started_at','break_minutes','total_minutes','net_minutes','shift_id','status','work_mode','late_minutes','early_logout_minutes','overtime_minutes','clock_in_note','clock_out_note','device_information','ip_address','location_data','approval_status','correction_status','correction_note','report_pending','manager_comment','created_at','updated_at'],
  attendance_corrections: ['attendance_id','employee_id','attendance_date','requested_clock_in','requested_clock_out','requested_status','reason','status','manager_comment','hr_comment','reviewed_by','reviewed_at','created_at','updated_at'],
  projects: ['project_code','project_name','client_name','client_contact_reference','project_manager_id','project_manager_name','assigned_employee_id','department_id','department_name','team_member_ids','start_date','target_delivery_date','actual_completion_date','status','priority','description','scope','budget_reference','payment_status','milestones','documents','demo_link','production_link','git_repository','supabase_project_reference','netlify_project_reference','internal_notes','created_by','created_at','updated_at'],
  project_members: ['project_id','employee_id','role_name','joined_at'],
  private_messages: ['sender_employee_id','sender_name','recipient_employee_id','recipient_name','subject','message','is_read','read_at','created_at'],
  tasks: ['task_code','title','description','department_id','department_name','project_id','project_name','client_name','assigned_by','assigned_by_name','assigned_to','assigned_to_name','team_id','priority','status','start_date','due_date','estimated_hours','actual_hours','progress','checklist','dependencies','labels','attachments','reference_links','comments','approval_required','completion_proof','manager_review','completed_at','created_at','updated_at'],
  reports: ['report_date','employee_id','employee_name','department_id','department_name','project_id','project_name','task_ids','work_completed','pending_work','work_in_progress','blockers','support_required','tomorrow_plan','productive_hours','additional_comments','external_links','department_data','status','reviewer_id','review_date','manager_comment','quality_rating','productivity_rating','rework_required','rework_deadline','reopened_by','created_at','updated_at'],
  leave_requests: ['employee_id','employee_name','leave_type_id','leave_type','start_date','end_date','number_of_days','half_day_session','reason','contact_during_leave','handover_details','backup_employee','backup_employee_id','attachment_path','manager_comment','hr_comment','status','manager_reviewed_by','manager_reviewed_at','hr_reviewed_by','hr_reviewed_at','created_at','updated_at'],
  announcements: ['title','message','category','priority','audience','department_id','department_name','role_id','specific_employee_ids','publish_date','expiry_date','attachment_path','created_by','created_by_name','read_confirmation_required','read_by','created_at','updated_at'],
  notifications: ['employee_id','type','title','message','link','metadata','is_read','read_at','created_at'],
  departments: ['name','code','manager_employee_id','status','created_at','updated_at'],
  designations: ['department_id','title','prefix','status','created_at','updated_at'],
  roles: ['name','code','description','configurable','is_active','created_at','updated_at'],
  permissions: ['module','permission','description','created_at'],
  role_permissions: ['role_id','permission_id','created_at'],
  shifts: ['name','start_time','end_time','grace_minutes','half_day_threshold_minutes','min_hours','overtime_threshold_minutes','weekly_off_days','is_active','created_at','updated_at'],
  holidays: ['name','date','type','department_id','is_optional','created_at'],
  assets: ['asset_id','type','name','brand','model','serial_number','condition','purchase_date','assigned_to','assigned_employee_id','issue_date','return_date','return_status','damage_notes','attachment_path','status','created_at','updated_at'],
  onboarding: ['employee_id','employee','checklist','completion','pending','status','owner_id','created_at','updated_at'],
  offboarding: ['employee_id','employee','resignation_recorded','notice_period','last_working_date','handover_status','assets_returned','access_revoked','checklist','status','created_at','updated_at'],
  documents: ['title','category','description','storage_path','external_url','visibility','department_id','role_id','status','version','expiry_date','uploaded_by','created_at','updated_at'],
  training: ['title','description','department','department_id','assigned_employee_ids','due_date','progress','status','external_url','storage_path','created_by','created_at','updated_at'],
  audit_logs: ['actor_user_id','actor_employee_id','actor','action','entity_type','entity_id','old_value','new_value','timestamp','ip_address','user_agent','metadata'],
  integrations: ['name','type','status','config','last_sync','created_at','updated_at'],
  settings: ['group','key','value','description','is_secret','updated_by','updated_at']
}

function cleanPayload(key, input) {
  const allowed = ALLOWED_FIELDS[key]
  if (!allowed) return input
  return Object.fromEntries(Object.entries(input).filter(([field, value]) => allowed.includes(field) && value !== undefined))
}

const state = {
  user: null,
  loading: true,
  sidebarOpen: false,
  sidebarCollapsed: false,
  sidebarScrollTop: 0,
  profileOpen: false,
  lastActivity: Date.now(),
  routeToken: 0,
  liveClockTimer: null
}

const NAV_GROUPS = [
  { label: 'Workspace', items: [
    ['Dashboard', '/dashboard', '▦'], ['Attendance', '/attendance', '◷'], ['My Tasks', '/tasks', '✓'],
    ['Daily Reports', '/reports', '▤'], ['My Projects', '/my-projects', '▣'], ['Projects', '/projects', '◈'], ['Leave', '/leave', '▧'], ['Performance', '/performance', '◎']
  ]},
  { label: 'Company', items: [
    ['Announcements', '/announcements', '◉'], ['Messages', '/messages', '✉'], ['Notifications', '/notifications', '●'], ['Documents', '/documents', '▱'],
    ['Training', '/training', '◇'], ['My Profile', '/profile', '◌']
  ]},
  { label: 'Manager', items: [
    ['Team Directory', '/team', '♟', ['super_admin','department_manager','team_leader'], 'team.view'],
    ['Team Attendance', '/team-attendance', '◫', ['super_admin','department_manager','team_leader'], 'team.view'],
    ['Team Workload', '/team-workload', '▥', ['super_admin','department_manager','team_leader'], 'tasks.assign'],
    ['Report Review', '/report-review', '☑', ['super_admin','department_manager','team_leader'], 'reports.review'],
    ['Leave Approvals', '/leave-approvals', '▰', ['super_admin','department_manager','team_leader'], 'leave.manage']
  ]},
  { label: 'HR Operations', items: [
    ['Employees', '/employees', '♟', ['super_admin','hr_admin'], 'employees.manage'],
    ['Attendance Management', '/attendance-management', '◷', ['super_admin','hr_admin'], 'attendance.manage'],
    ['Corrections', '/attendance-corrections', '☑', ['super_admin','hr_admin'], 'attendance.manage'],
    ['Leave Management', '/leave-management', '▧', ['super_admin','hr_admin'], 'leave.manage'],
    ['Holidays', '/holidays', '✦', ['super_admin','hr_admin'], 'leave.manage'],
    ['Shifts', '/shifts', '◷', ['super_admin','hr_admin'], 'attendance.manage'],
    ['Onboarding', '/onboarding', '◫', ['super_admin','hr_admin'], 'employees.manage'],
    ['Offboarding', '/offboarding', '↪', ['super_admin','hr_admin'], 'employees.manage'],
    ['Assets', '/assets', '▱', ['super_admin','hr_admin'], 'assets.manage']
  ]},
  { label: 'Administration', items: [
    ['Departments', '/admin/departments', '▦', ['super_admin']], ['Designations', '/admin/designations', '▣', ['super_admin']],
    ['Roles', '/admin/roles', '◈', ['super_admin']], ['Permissions', '/admin/permissions', '⌁', ['super_admin']],
    ['Audit Logs', '/admin/audit-logs', '▤', ['super_admin']], ['Integrations', '/admin/integrations', '⌘', ['super_admin']],
    ['System Settings', '/admin/settings', '⚙', ['super_admin']]
  ]}
]

const ROUTE_META = {
  '/dashboard': ['Dashboard', 'Overview of your workforce activity and priorities.'],
  '/attendance': ['Attendance', 'Clock in, clock out and review your attendance history.'],
  '/tasks': ['My Tasks', 'Track assigned work, progress and deadlines.'],
  '/reports': ['Daily Reports', 'Submit work updates and review reporting history.'],
  '/projects': ['Projects', 'View active projects, teams and delivery status.'],
  '/leave': ['Leave', 'Apply for leave and track approvals.'],
  '/performance': ['Performance', 'Review productivity, completion and reporting metrics.'],
  '/announcements': ['Announcements', 'Company-wide updates and important notices.'],
  '/messages': ['Private Messages', 'Private employee-to-employee messages protected by database access rules.'],
  '/notifications': ['Notifications', 'Your latest alerts and activity updates.'],
  '/documents': ['Documents', 'Company policies, SOPs and shared resources.'],
  '/training': ['Training', 'Assigned learning items and completion progress.'],
  '/profile': ['My Profile', 'Personal, employment and contact information.'],
  '/settings': ['Preferences', 'Theme, display and session preferences.'],
  '/help': ['Help & Support', 'Common guidance for using Workforce OS.'],
  '/diagnostics': ['System Check', 'Verifies which build is live and which database features are installed.'],
  '/my-projects': ['My Projects', 'Projects assigned to you, with the full brief and your work timeline.'],
  '/team': ['Team Directory', 'Employees available to your team and department.'],
  '/team-attendance': ['Team Attendance', 'Today’s attendance across your team.'],
  '/team-workload': ['Team Workload', 'Task allocation and workload overview.'],
  '/report-review': ['Report Review', 'Review submitted employee daily reports.'],
  '/leave-approvals': ['Leave Approvals', 'Approve or reject employee leave requests.'],
  '/employees': ['Employees', 'Manage employee records and account status.'],
  '/attendance-management': ['Attendance Management', 'Review attendance records across employees.'],
  '/attendance-corrections': ['Attendance Corrections', 'Review employee correction requests.'],
  '/leave-management': ['Leave Management', 'HR-level leave review and approval.'],
  '/holidays': ['Holidays', 'Manage company and national holidays.'],
  '/shifts': ['Shifts', 'Manage working hours and attendance rules.'],
  '/onboarding': ['Onboarding', 'Track new employee onboarding checklists.'],
  '/offboarding': ['Offboarding', 'Track employee exit checklists.'],
  '/assets': ['Assets', 'Track assigned devices, accounts and resources.'],
  '/admin/departments': ['Departments', 'Manage company departments.'],
  '/admin/designations': ['Designations', 'Manage job titles and employee ID prefixes.'],
  '/admin/roles': ['Roles', 'Review workforce access roles.'],
  '/admin/permissions': ['Role Permissions', 'Manage module access by role.'],
  '/admin/audit-logs': ['Audit Logs', 'Review important application activity.'],
  '/admin/integrations': ['Integrations', 'Review connected services and deployment tools.'],
  '/admin/settings': ['System Settings', 'Manage company-level system configuration.']
}

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#039;')
}

function attr(value) { return esc(value).replaceAll('\n', '&#10;') }
function today() { const d = new Date(); const y = d.getFullYear(); const m = String(d.getMonth()+1).padStart(2,'0'); const day = String(d.getDate()).padStart(2,'0'); return `${y}-${m}-${day}` }
function nowIso() { return new Date().toISOString() }
function uid() { return globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(16).slice(2)}` }
function initials(name = 'User') { return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() }
function human(value = '') { return String(value).replaceAll('_', ' ').replace(/\b\w/g, match => match.toUpperCase()) }
function formatDate(value) { if (!value) return '-'; const d = new Date(value); return Number.isNaN(d.valueOf()) ? String(value) : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) }
function formatTime(value) { if (!value) return '-'; const d = new Date(value); return Number.isNaN(d.valueOf()) ? String(value) : d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) }
function formatDateTime(value) { return value ? `${formatDate(value)} · ${formatTime(value)}` : '-' }
function hours(minutes = 0) { return `${(Number(minutes || 0) / 60).toFixed(1)}h` }
function currentPath() { const raw = location.hash.replace(/^#/, '') || '/dashboard'; return raw.startsWith('/') ? raw : `/${raw}` }
function go(path) { state.profileOpen = false; state.sidebarOpen = false; if (currentPath() === path) renderRoute(); else location.hash = path }
function isManager() { return ['super_admin', 'department_manager', 'team_leader'].includes(state.user?.role) || can('tasks.assign') }
function isHR() { return ['super_admin', 'hr_admin'].includes(state.user?.role) }
function can(permission) { return Boolean(state.user && (state.user.role === 'super_admin' || state.user.permissions?.includes('*') || state.user.permissions?.includes(permission))) }
function ownOrManage(employeeId) { return state.user?.id === employeeId || isManager() || isHR() }

function tone(value = '') {
  const v = String(value).toLowerCase()
  if (/(approved|active|completed|present|published|configured|ready|assigned|success)/.test(v)) return 'success'
  if (/(rejected|disabled|terminated|cancelled|urgent|overdue|failed|blocked)/.test(v)) return 'danger'
  if (/(pending|submitted|review|progress|leave|planned|draft|high|changes)/.test(v)) return 'warning'
  if (/(development|employee|normal|hybrid)/.test(v)) return 'primary'
  return 'neutral'
}
function badge(value) { return `<span class="badge ${tone(value)}">${esc(human(value || '-'))}</span>` }
function progress(value) { const n = Math.max(0, Math.min(100, Number(value || 0))); return `<div class="progress" title="${n}%"><span style="width:${n}%"></span></div>` }
function pageHeader(title, description, actions = '') { return `<div class="page-header"><div><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="page-actions">${actions}</div></div>` }
function button(label, action, variant = '', extra = '') { return `<button class="button ${variant}" data-action="${esc(action)}" ${extra}>${label}</button>` }
function card(title, body, action = '') { return `<section class="card"><div class="card-head"><h2>${esc(title)}</h2>${action}</div><div class="card-body">${body}</div></section>` }
function stat(label, value, icon, meta = '') { return `<div class="card stat-card"><div class="stat-top"><span class="stat-label">${esc(label)}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${esc(value)}</div><div class="stat-meta">${esc(meta)}</div></div>` }
function empty(message = 'No records found.') { return `<div class="table-empty">${esc(message)}</div>` }
function loadingCard(message = 'Loading...') { return `<div class="card card-pad"><div class="boot-screen" style="min-height:220px"><div class="spinner"></div><p>${esc(message)}</p></div></div>` }

function toast(message, kind = 'success', title = '') {
  const item = document.createElement('div')
  item.className = `toast ${kind}`
  item.innerHTML = `<div class="toast-icon">${kind === 'error' ? '⚠' : kind === 'success' ? '✓' : 'ℹ'}</div><div><strong>${esc(title || (kind === 'error' ? 'Something went wrong' : 'Done'))}</strong><p>${esc(message)}</p></div>`
  toastRoot.appendChild(item)
  setTimeout(() => item.remove(), 4500)
}

function getStored(key) {
  return localStorage.getItem(key) || sessionStorage.getItem(key)
}
function setStored(key, value, remember = true) {
  const target = remember ? localStorage : sessionStorage
  const other = remember ? sessionStorage : localStorage
  target.setItem(key, value)
  other.removeItem(key)
}
function removeStored(key) { localStorage.removeItem(key); sessionStorage.removeItem(key) }

class DemoRepository {
  getDb() {
    try { return JSON.parse(localStorage.getItem(STORAGE_DB)) || this.reset() }
    catch { return this.reset() }
  }
  reset() { const db = createDemoDatabase(); localStorage.setItem(STORAGE_DB, JSON.stringify(db)); return db }
  save(db) { localStorage.setItem(STORAGE_DB, JSON.stringify(db)) }
  async list(key) { return [...(this.getDb()[key] || [])] }
  async create(key, input) { const db = this.getDb(); const row = { ...input, id: input.id || uid() }; db[key] ||= []; db[key].unshift(row); this.save(db); return row }
  async update(key, id, patch) { const db = this.getDb(); const index = (db[key] || []).findIndex(row => row.id === id); if (index < 0) throw new Error('Record not found'); db[key][index] = { ...db[key][index], ...patch }; this.save(db); return db[key][index] }
  async remove(key, id) { const db = this.getDb(); db[key] = (db[key] || []).filter(row => row.id !== id); this.save(db) }
  async rpc() { const error = new Error('RPC is not available in demo mode (PGRST202)'); error.status = 404; throw error }
  async uploadFile(bucket, file) {
    const safe = String(file?.name || 'file').replace(/[^\w.\-]+/g, '_').replace(/_{2,}/g, '_')
    return `demo/${Date.now()}-${safe}`
  }
  async signedUrl() { throw new Error('File downloads are not available in demo mode.') }
  async removeFile() { /* nothing stored in demo mode */ }
}

class SupabaseRestRepository {
  constructor(config) {
    this.url = config.SUPABASE_URL.replace(/\/$/, '')
    this.key = config.SUPABASE_PUBLISHABLE_KEY
    this.schema = config.SUPABASE_SCHEMA || 'public'
  }
  get session() { try { return JSON.parse(getStored(STORAGE_SESSION) || 'null') } catch { return null } }
  saveSession(session, remember = localStorage.getItem(STORAGE_REMEMBER) !== 'false') {
    if (!session) { removeStored(STORAGE_SESSION); return }
    setStored(STORAGE_SESSION, JSON.stringify(session), remember)
  }
  headers(profile = true, json = true) {
    const session = this.session
    const headers = { apikey: this.key, Authorization: `Bearer ${session?.access_token || this.key}` }
    if (json) headers['Content-Type'] = 'application/json'
    if (profile) { headers['Accept-Profile'] = this.schema; headers['Content-Profile'] = this.schema }
    return headers
  }
  async parse(response) {
    const text = await response.text()
    let body = null
    try { body = text ? JSON.parse(text) : null } catch { body = text }
    if (!response.ok) {
      const message = body?.message || body?.msg || body?.error_description || body?.error || (typeof body === 'string' ? body : '') || `Request failed (${response.status})`
      const error = new Error(message)
      error.status = response.status
      error.details = body
      throw error
    }
    return body
  }
  async signInEmail(email, password, remember) {
    const response = await fetch(`${this.url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: this.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
    const session = await this.parse(response)
    this.saveSession(session, remember)
    return session
  }
  async signInEmployee(identifier, password, remember) {
    const response = await fetch(`${this.url}/functions/v1/${encodeURIComponent(CONFIG.EDGE_LOGIN_FUNCTION)}`, {
      method: 'POST', headers: { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: identifier, password })
    })
    let body
    try { body = await this.parse(response) }
    catch (error) {
      let fallbackMessage = error.message
      try {
        const rows = await this.publicEmployeeLookup(identifier)
        const email = rows?.[0]?.company_email
        if (email) return this.signInEmail(email, password, remember)
      } catch { /* public employee lookup may be blocked by RLS */ }
      const wrapped = new Error(`Employee-ID login failed: ${fallbackMessage}. Use your company email, or deploy/fix the “${CONFIG.EDGE_LOGIN_FUNCTION}” Edge Function.`)
      wrapped.status = error.status
      throw wrapped
    }
    if (!body?.access_token || !body?.refresh_token) throw new Error('Employee-ID login service returned an invalid session.')
    this.saveSession(body, remember)
    return body
  }
  async publicEmployeeLookup(employeeId) {
    const params = new URLSearchParams({ select: 'company_email', employee_id: `eq.${employeeId}` })
    const response = await fetch(`${this.url}/rest/v1/employees?${params}`, { headers: { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Accept-Profile': this.schema } })
    return this.parse(response)
  }
  async refreshSession() {
    const session = this.session
    if (!session?.refresh_token) return null
    const response = await fetch(`${this.url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: this.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }) })
    const fresh = await this.parse(response)
    this.saveSession(fresh)
    return fresh
  }
  async authUser() {
    let session = this.session
    if (!session?.access_token) return null
    let response = await fetch(`${this.url}/auth/v1/user`, { headers: this.headers(false, false) })
    if (response.status === 401 && session.refresh_token) {
      await this.refreshSession()
      response = await fetch(`${this.url}/auth/v1/user`, { headers: this.headers(false, false) })
    }
    return this.parse(response)
  }
  async signOut() {
    try { if (this.session?.access_token) await fetch(`${this.url}/auth/v1/logout`, { method: 'POST', headers: this.headers(false, false) }) } catch { /* local logout still proceeds */ }
    this.saveSession(null)
  }
  async recover(email) {
    const redirectTo = `${location.origin}${location.pathname}#/login`
    const response = await fetch(`${this.url}/auth/v1/recover`, { method: 'POST', headers: { apikey: this.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, redirect_to: redirectTo }) })
    return this.parse(response)
  }
  async request(path, options = {}, retry = true) {
    let response = await fetch(`${this.url}${path}`, { ...options, headers: { ...this.headers(true, options.body !== undefined), ...(options.headers || {}) } })
    if (response.status === 401 && retry && this.session?.refresh_token) {
      await this.refreshSession()
      response = await fetch(`${this.url}${path}`, { ...options, headers: { ...this.headers(true, options.body !== undefined), ...(options.headers || {}) } })
    }
    return this.parse(response)
  }
  async list(key, filters = {}) {
    const table = TABLES[key]
    if (!table) throw new Error(`Unknown data module: ${key}`)
    const params = new URLSearchParams({ select: '*' })
    Object.entries(filters).forEach(([field, value]) => { if (value !== undefined && value !== null && value !== '') params.set(field, `eq.${value}`) })
    return this.request(`/rest/v1/${table}?${params.toString()}`, { method: 'GET', headers: { Prefer: 'count=exact' } })
  }
  async create(key, input) {
    const table = TABLES[key]
    const rows = await this.request(`/rest/v1/${table}`, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(cleanPayload(key, input)) })
    return Array.isArray(rows) ? rows[0] : rows
  }
  async update(key, id, patch) {
    const table = TABLES[key]
    const params = new URLSearchParams({ id: `eq.${id}` })
    const rows = await this.request(`/rest/v1/${table}?${params}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(cleanPayload(key, patch)) })
    return Array.isArray(rows) ? rows[0] : rows
  }
  async remove(key, id) {
    const table = TABLES[key]
    const params = new URLSearchParams({ id: `eq.${id}` })
    await this.request(`/rest/v1/${table}?${params}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
  }
  async rpc(functionName, payload = {}) {
    return this.request(`/rest/v1/rpc/${encodeURIComponent(functionName)}`, {
      method: 'POST',
      body: JSON.stringify(payload)
    })
  }
  // --- Supabase Storage -----------------------------------------------------
  // Buckets are private, so files are read through short-lived signed URLs
  // rather than public links.
  storageHeaders() {
    return { apikey: this.key, Authorization: `Bearer ${this.session?.access_token || this.key}` }
  }
  async uploadFile(bucket, file, folder = '') {
    if (!file) throw new Error('No file selected.')
    const safeName = String(file.name || 'file')
      .replace(/[^\w.\-]+/g, '_')
      .replace(/_{2,}/g, '_')
      .slice(-120)
    const objectPath = `${folder ? `${folder.replace(/^\/|\/$/g, '')}/` : ''}${Date.now()}-${safeName}`
    const response = await fetch(
      `${this.url}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath.split('/').map(encodeURIComponent).join('/')}`,
      {
        method: 'POST',
        headers: { ...this.storageHeaders(), 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'true' },
        body: file
      }
    )
    if (!response.ok) {
      const text = await response.text()
      let body = null
      try { body = JSON.parse(text) } catch { body = text }
      const message = body?.message || body?.error || (typeof body === 'string' ? body : '') || `Upload failed (${response.status})`
      const error = new Error(message)
      error.status = response.status
      throw error
    }
    return objectPath
  }
  async signedUrl(bucket, objectPath, expiresIn = 3600) {
    const response = await fetch(
      `${this.url}/storage/v1/object/sign/${encodeURIComponent(bucket)}/${String(objectPath).split('/').map(encodeURIComponent).join('/')}`,
      { method: 'POST', headers: { ...this.storageHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn }) }
    )
    const text = await response.text()
    let parsed = null
    try { parsed = JSON.parse(text) } catch { parsed = null }
    if (!response.ok) throw new Error(parsed?.message || parsed?.error || `Could not create a download link (${response.status})`)
    const signed = parsed?.signedURL || parsed?.signedUrl
    if (!signed) throw new Error('The storage service did not return a download link.')
    return `${this.url}/storage/v1${signed.startsWith('/') ? signed : `/${signed}`}`
  }
  async removeFile(bucket, objectPath) {
    await fetch(
      `${this.url}/storage/v1/object/${encodeURIComponent(bucket)}/${String(objectPath).split('/').map(encodeURIComponent).join('/')}`,
      { method: 'DELETE', headers: this.storageHeaders() }
    )
  }
  async invoke(functionName, payload) {
    const response = await fetch(`${this.url}/functions/v1/${encodeURIComponent(functionName)}`, {
      method: 'POST', headers: { apikey: this.key, Authorization: `Bearer ${this.session?.access_token || ''}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    })
    return this.parse(response)
  }
  async adminCreateEmployee(payload) { return this.invoke('admin-create-employee', payload) }
}

const repository = CONFIG.DEMO_MODE ? new DemoRepository() : new SupabaseRestRepository(CONFIG)

async function list(key, filters) {
  const rows = await repository.list(key, filters)
  return Array.isArray(rows) ? rows : []
}

async function loadProfile() {
  if (CONFIG.DEMO_MODE) {
    const sessionId = getStored(STORAGE_DEMO_SESSION)
    if (!sessionId) return null
    return (await list('employees')).find(row => row.id === sessionId) || null
  }
  const authUser = await repository.authUser()
  if (!authUser?.id) return null
  const employees = await repository.list('employees', { auth_user_id: authUser.id })
  const row = employees[0]
  if (!row) throw new Error('Your login exists, but no employee profile is linked to this Auth user. Run the employee linking SQL in the Supabase setup folder.')

  // Separate lookups avoid PGRST201 relationship ambiguity caused by nested PostgREST joins.
  const optionalList = async key => { try { return await list(key) } catch (error) { console.warn(`Optional profile lookup failed: ${key}`, error); return [] } }
  const [departments, designations, roles, rolePermissions, permissions, shifts] = await Promise.all([
    optionalList('departments'), optionalList('designations'), optionalList('roles'), optionalList('role_permissions'), optionalList('permissions'), optionalList('shifts')
  ])
  const department = departments.find(item => item.id === row.department_id)
  const designation = designations.find(item => item.id === row.designation_id)
  const role = roles.find(item => item.id === row.role_id)
  const shift = shifts.find(item => item.id === row.shift_id)
  const permissionIds = rolePermissions.filter(item => item.role_id === row.role_id).map(item => item.permission_id)
  const grants = permissions.filter(item => permissionIds.includes(item.id)).map(item => item.permission).filter(Boolean)
  const profile = {
    ...row,
    department_name: department?.name || row.department_name || 'Unassigned',
    designation_name: designation?.title || row.designation_name || 'Employee',
    shift_name: shift?.name || row.shift_name || '',
    role: role?.code || row.role_code || 'employee',
    permissions: role?.code === 'super_admin' ? ['*'] : grants,
    status: row.account_status || row.status || 'active'
  }
  if (!['active', 'on_leave'].includes(profile.status)) {
    await signOut()
    throw new Error('Your employee account is inactive or disabled.')
  }
  return profile
}

async function signIn(identifier, password, remember) {
  localStorage.setItem(STORAGE_REMEMBER, remember ? 'true' : 'false')
  if (CONFIG.DEMO_MODE) {
    const normalized = identifier.trim().toLowerCase()
    const match = DEMO_ACCOUNTS.find(item => item.identifier.toLowerCase() === normalized && item.password === password)
    if (!match) throw new Error('Invalid email / employee ID or password.')
    setStored(STORAGE_DEMO_SESSION, match.employeeId, remember)
  } else if (identifier.includes('@')) {
    try { await repository.signInEmail(identifier.trim(), password, remember) }
    catch (error) { throw new Error(explainLoginError(error, identifier.trim())) }
  } else {
    try { await repository.signInEmployee(identifier.trim(), password, remember) }
    catch (error) { throw new Error(explainLoginError(error, identifier.trim())) }
  }
  state.user = await loadProfile()
  if (!state.user) {
    throw new Error('Your password was correct, but no employee record is linked to this login. An administrator needs to run supabase/setup/10_FIX_LOGIN.sql, or link your account under Administration → Employees.')
  }
}

/**
 * "Invalid login credentials" is Supabase Auth's single response for several
 * different situations, which makes it useless on its own. This adds the
 * context needed to work out which situation applies.
 */
function explainLoginError(error, identifier = '') {
  const message = String(error?.message || 'Sign in failed')
  const byEmail = identifier.includes('@')

  if (/Invalid login credentials/i.test(message)) {
    return byEmail
      ? `No account matched ${identifier} with that password. Either the password is wrong, or no login exists for this email yet. An administrator can check with supabase/setup/10_FIX_LOGIN.sql, or create the account under Authentication → Users.`
      : `Employee ID "${identifier}" and that password did not match. Try signing in with your company email instead — employee ID sign-in needs the resolve-employee-login function deployed.`
  }
  if (/Email not confirmed/i.test(message)) {
    return 'This account exists but its email address has never been confirmed, so Supabase is refusing the sign-in. An administrator should open Authentication → Users, select the account, and confirm the email.'
  }
  if (/For security purposes|rate limit|too many/i.test(message)) {
    return 'Too many sign-in attempts. Wait about a minute and try again.'
  }
  if (/user is banned|banned/i.test(message)) {
    return 'This account has been suspended. Contact your administrator.'
  }
  if (/Failed to fetch|NetworkError|load failed/i.test(message)) {
    return 'Could not reach the server. Check your internet connection and try again.'
  }
  if (/not found|404/i.test(message) && !byEmail) {
    return `Employee ID sign-in is unavailable because the resolve-employee-login function is not deployed. Use your company email address instead.`
  }
  return message
}

async function signOut() {
  try { messagingModule?.stopPolling?.() } catch { /* ignore */ }
  messagingModule = null
  if (CONFIG.DEMO_MODE) removeStored(STORAGE_DEMO_SESSION)
  else await repository.signOut()
  state.user = null
  location.hash = '/login'
}

function visibleNavGroups() {
  return NAV_GROUPS.map(group => ({
    ...group,
    items: group.items.filter(([, , , roles, permission]) => !roles || roles.includes(state.user?.role) || (permission && can(permission)))
  })).filter(group => group.items.length)
}

function avatarHtml(user, className = '') {
  if (user?.profile_photo_url) return `<div class="avatar ${className}"><img src="${attr(user.profile_photo_url)}" alt="${attr(user.full_name)}" /></div>`
  return `<div class="avatar ${className}">${esc(initials(user?.full_name))}</div>`
}

function renderLogin(errorMessage = '') {
  document.title = `Sign in · ${CONFIG.APP_NAME}`
  app.innerHTML = `
    <main class="login-page">
      <section class="login-visual">
        <div class="login-brand"><div class="brand-mark">IT</div><div><strong>ITCYBER</strong><span>Workforce OS</span></div></div>
        <div class="login-copy">
          <h1>One workspace.<br/>Every workday.</h1>
          <p>Attendance, tasks, daily reporting, projects, leave, HR operations and role-based administration in one responsive employee portal.</p>
        </div>
        <div class="login-points"><span class="login-point">Secure Supabase Auth</span><span class="login-point">Role-based access</span><span class="login-point">Mobile responsive</span><span class="login-point">No React or build step</span></div>
      </section>
      <section class="login-panel">
        <form id="login-form" class="login-card" novalidate>
          <h2>Welcome back</h2>
          <p>Enter your company email or employee ID and password.</p>
          ${errorMessage ? `<div class="error-box" style="margin-bottom:16px">${esc(errorMessage)}</div>` : ''}
          <div class="field" style="margin-bottom:15px">
            <label for="identifier">Email or Employee ID</label>
            <input class="input" id="identifier" name="identifier" autocomplete="username" placeholder="name@company.com or ITC-BDE-001" required />
          </div>
          <div class="field" style="margin-bottom:13px">
            <label for="password">Password</label>
            <div class="input-wrap"><input class="input" id="password" name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required /><button type="button" class="input-action" data-action="toggle-password" aria-label="Show password">◉</button></div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px">
            <label class="checkbox-row"><input type="checkbox" name="remember" checked />Remember me</label>
            <button type="button" class="button ghost small" data-action="forgot-password">Forgot password?</button>
          </div>
          <button class="button full" id="login-submit" type="submit">Sign in securely</button>
          <div id="login-inline-error"></div>
          <p class="login-footer">Authorized ITCYBER users only. Sessions are protected by Supabase authentication and database RLS policies.</p>
        </form>
      </section>
    </main>`

  document.querySelector('#login-form')?.addEventListener('submit', async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const identifier = String(form.get('identifier') || '').trim()
    const password = String(form.get('password') || '')
    const remember = form.get('remember') === 'on'
    const errorBox = document.querySelector('#login-inline-error')
    const submit = document.querySelector('#login-submit')
    errorBox.innerHTML = ''
    if (!identifier || !password) { errorBox.innerHTML = '<div class="error-box" style="margin-top:14px">Enter both your login ID and password.</div>'; return }
    submit.disabled = true
    submit.innerHTML = '<span class="spinner" style="width:18px;height:18px;border-width:2px"></span> Signing in...'
    try {
      await signIn(identifier, password, remember)
      go('/dashboard')
    } catch (error) {
      console.error(error)
      errorBox.innerHTML = `<div class="error-box" style="margin-top:14px">${esc(error.message || 'Login failed')}</div>`
    } finally {
      submit.disabled = false
      submit.textContent = 'Sign in securely'
    }
  })

  document.querySelector('[data-action="toggle-password"]')?.addEventListener('click', event => {
    const input = document.querySelector('#password')
    input.type = input.type === 'password' ? 'text' : 'password'
    event.currentTarget.textContent = input.type === 'password' ? '◉' : '◎'
  })
  document.querySelector('[data-action="forgot-password"]')?.addEventListener('click', forgotPassword)
}

async function forgotPassword() {
  if (CONFIG.DEMO_MODE) { toast('Password recovery is not available in demo mode.', 'info'); return }
  const email = prompt('Enter your company email address:')
  if (!email) return
  try { await repository.recover(email.trim()); toast('Password reset instructions were sent if the email exists.', 'success') }
  catch (error) { toast(error.message, 'error', 'Unable to send reset email') }
}

function uiIcon(name) {
  const icons = {
    help: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M9.8 9a2.4 2.4 0 1 1 3.9 1.9c-.9.7-1.7 1.1-1.7 2.3"></path><path d="M12 17h.01"></path></svg>',
    sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.7"></circle><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"></path></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.2A8.4 8.4 0 0 1 8.8 3.8 8.4 8.4 0 1 0 20.2 15.2Z"></path></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg>',
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"></rect><path d="m3.5 7 8.5 6 8.5-6"></path></svg>'
  }
  return icons[name] || ''
}

function renderShell() {
  const path = currentPath()
  // Keep the navigation at the same scroll position when route/profile/theme rerenders the shell.
  const existingNav = document.querySelector('.sidebar-nav')
  if (existingNav) state.sidebarScrollTop = existingNav.scrollTop

  const groups = visibleNavGroups()
  const nav = groups.map(group => `
    <div class="nav-group"><p class="nav-group-title">${esc(group.label)}</p>
      ${group.items.map(([label, to, icon]) => `<button class="nav-link ${path === to ? 'active' : ''}" data-route="${to}" title="${attr(label)}" ${path === to ? 'aria-current="page"' : ''}><span class="nav-icon">${icon}</span><span class="nav-label">${esc(label)}</span>${to === '/messages' ? '<span class="nav-badge"></span>' : ''}</button>`).join('')}
    </div>`).join('')

  app.innerHTML = `
    <div class="app-shell">
      ${state.sidebarOpen ? '<button class="overlay" data-action="close-sidebar" aria-label="Close menu"></button>' : ''}
      <aside class="sidebar ${state.sidebarOpen ? 'open' : ''} ${state.sidebarCollapsed ? 'collapsed' : ''}">
        <div class="sidebar-header">
          <button class="sidebar-brand logo-only" data-route="/dashboard" aria-label="Open dashboard" title="IT CYBER Workforce OS">
            <img class="sidebar-logo" src="assets/images/it-cyber-logo.webp" alt="IT CYBER" />
          </button>
          <button class="icon-button mobile-menu" data-action="close-sidebar" aria-label="Close menu">×</button>
        </div>
        <nav class="sidebar-nav">${nav}</nav>
        <div class="sidebar-footer"><button class="collapse-button" data-action="collapse-sidebar"><span>${state.sidebarCollapsed ? '→' : '←'}</span><span class="collapse-label">${state.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span></button><button class="build-tag collapse-label" data-route="/diagnostics" title="Open System Check">Build ${esc(CONFIG.BUILD_VERSION || 'unknown')}</button></div>
      </aside>
      <div class="main-shell ${state.sidebarCollapsed ? 'sidebar-collapsed' : ''}">
        <header class="topbar">
          <button class="icon-button mobile-menu" data-action="open-sidebar" aria-label="Open menu">☰</button>
          <div class="top-search"><span class="search-symbol">⌕</span><input id="global-search" class="input" placeholder="Search pages and modules..." autocomplete="off" /><div id="search-results"></div></div>
          <div class="top-actions">
            <button class="icon-button top-icon" data-route="/help" title="Help & Support" aria-label="Help & Support">${uiIcon('help')}</button>
            <button class="icon-button top-icon" data-action="toggle-theme" title="${document.documentElement.classList.contains('dark') ? 'Switch to light theme' : 'Switch to dark theme'}" aria-label="Toggle theme">${uiIcon(document.documentElement.classList.contains('dark') ? 'sun' : 'moon')}</button>
            <button class="icon-button top-icon notification-button" data-route="/messages" title="Messages" aria-label="Messages">${uiIcon('mail')}<span data-message-count></span></button>
            <button class="icon-button top-icon notification-button" data-route="/notifications" title="Notifications" aria-label="Notifications">${uiIcon('bell')}<span id="notification-count"></span></button>
            <div class="profile-menu-wrap">
              <button class="profile-button" data-action="toggle-profile">${avatarHtml(state.user)}<span class="profile-copy"><strong>${esc(state.user?.full_name)}</strong><span>${esc(state.user?.designation_name)}</span></span><span>⌄</span></button>
              ${state.profileOpen ? `<div class="dropdown"><div class="dropdown-head"><strong>${esc(state.user?.full_name)}</strong><span>${esc(state.user?.company_email)}</span></div><button data-route="/profile">◌ My Profile</button><button data-route="/settings">⚙ Preferences</button><button class="danger" data-action="sign-out">↪ Sign out</button></div>` : ''}
            </div>
          </div>
        </header>
        <main id="page-content" class="content"><div class="page-enter">${loadingCard('Loading page...')}</div></main>
      </div>
      <nav class="mobile-bottom">
        ${[['Home','/dashboard','▦'],['Clock','/attendance','◷'],['Tasks','/tasks','✓'],['Chat','/messages','✉'],['Profile','/profile','◌']].map(([label,to,icon]) => `<button class="${path === to ? 'active' : ''}" data-route="${to}"><span style="font-size:18px">${icon}</span>${label}</button>`).join('')}
      </nav>
    </div>`

  const newNav = document.querySelector('.sidebar-nav')
  if (newNav) {
    newNav.scrollTop = Number(state.sidebarScrollTop || 0)
    const active = newNav.querySelector('.nav-link.active')
    if (active) {
      const navRect = newNav.getBoundingClientRect()
      const activeRect = active.getBoundingClientRect()
      if (activeRect.top < navRect.top || activeRect.bottom > navRect.bottom) {
        active.scrollIntoView({ block: 'nearest' })
        state.sidebarScrollTop = newNav.scrollTop
      }
    }
    newNav.addEventListener('scroll', () => { state.sidebarScrollTop = newNav.scrollTop }, { passive: true })
  }

  bindShellEvents()
  updateNotificationCount()
  updateMessageCount()
}

function bindShellEvents() {
  document.querySelectorAll('[data-route]').forEach(node => node.addEventListener('click', () => { const nav = document.querySelector('.sidebar-nav'); if (nav) state.sidebarScrollTop = nav.scrollTop; go(node.dataset.route) }))
  document.querySelector('[data-action="open-sidebar"]')?.addEventListener('click', () => { state.sidebarOpen = true; renderShell(); renderRouteContent() })
  document.querySelectorAll('[data-action="close-sidebar"]').forEach(node => node.addEventListener('click', () => { state.sidebarOpen = false; renderShell(); renderRouteContent() }))
  document.querySelector('[data-action="collapse-sidebar"]')?.addEventListener('click', () => { state.sidebarCollapsed = !state.sidebarCollapsed; localStorage.setItem('itcyber-sidebar-collapsed', String(state.sidebarCollapsed)); renderShell(); renderRouteContent() })
  document.querySelector('[data-action="toggle-theme"]')?.addEventListener('click', toggleTheme)
  document.querySelector('[data-action="toggle-profile"]')?.addEventListener('click', () => { state.profileOpen = !state.profileOpen; renderShell(); renderRouteContent() })
  document.querySelector('[data-action="sign-out"]')?.addEventListener('click', signOut)
  const searchInput = document.querySelector('#global-search')
  searchInput?.addEventListener('input', event => {
    const query = event.target.value.trim().toLowerCase()
    const results = document.querySelector('#search-results')
    if (!query) { results.innerHTML = ''; return }
    const matches = visibleNavGroups().flatMap(group => group.items).filter(([label]) => label.toLowerCase().includes(query)).slice(0, 7)
    results.innerHTML = matches.length ? `<div class="search-results">${matches.map(([label,to,icon]) => `<button class="search-result" data-search-route="${to}"><span>${icon}</span>${esc(label)}</button>`).join('')}</div>` : ''
    results.querySelectorAll('[data-search-route]').forEach(button => button.addEventListener('click', () => go(button.dataset.searchRoute)))
  })
}

function setPage(html) {
  const target = document.querySelector('#page-content')
  if (!target) return
  target.innerHTML = `<div class="page-enter">${html}</div>`
  // Every table produced by tableHtml() becomes sortable, filterable and paged
  // without any page having to opt in.
  requestAnimationFrame(() => enhanceTables(target))
}

/**
 * Progressive enhancement for data tables.
 * Runs on the rendered DOM, so it applies to every module at once and does not
 * require call sites to change.
 */
function enhanceTables(root) {
  root.querySelectorAll('.table-wrap').forEach(wrap => {
    const table = wrap.querySelector('table')
    if (!table || table.dataset.enhanced === '1') return
    const tbody = table.tBodies[0]
    if (!tbody) return
    const rows = [...tbody.rows]
    if (rows.length < 2) return
    table.dataset.enhanced = '1'

    const view = { sortIndex: -1, direction: 1, query: '', page: 1, size: 12 }
    const headers = [...table.tHead.rows[0].cells]

    // ---- toolbar -----------------------------------------------------------
    const showToolbar = rows.length >= 6
    let toolbar = null
    let status = null
    if (showToolbar) {
      toolbar = document.createElement('div')
      toolbar.className = 'dt-toolbar'
      toolbar.innerHTML = `
        <input class="input dt-filter" type="search" placeholder="Filter ${rows.length} rows..." aria-label="Filter table rows" />
        <span class="dt-status"></span>`
      wrap.parentNode.insertBefore(toolbar, wrap)
      status = toolbar.querySelector('.dt-status')
      toolbar.querySelector('.dt-filter').addEventListener('input', event => {
        view.query = event.target.value.trim().toLowerCase()
        view.page = 1
        apply()
      })
    }

    // ---- pagination --------------------------------------------------------
    let pager = null
    if (rows.length > view.size) {
      pager = document.createElement('div')
      pager.className = 'dt-pager'
      wrap.parentNode.insertBefore(pager, wrap.nextSibling)
    }

    // ---- sorting -----------------------------------------------------------
    const sortableIndexes = headers
      .map((cell, index) => (/^actions$/i.test(cell.textContent.trim()) ? -1 : index))
      .filter(index => index >= 0)

    sortableIndexes.forEach(index => {
      const cell = headers[index]
      cell.classList.add('dt-sortable')
      cell.setAttribute('role', 'button')
      cell.setAttribute('tabindex', '0')
      cell.innerHTML = `${cell.innerHTML}<span class="dt-arrow"></span>`
      const trigger = () => {
        if (view.sortIndex === index) view.direction *= -1
        else { view.sortIndex = index; view.direction = 1 }
        headers.forEach(other => other.querySelector('.dt-arrow')?.replaceChildren())
        const arrow = cell.querySelector('.dt-arrow')
        if (arrow) arrow.textContent = view.direction === 1 ? '▲' : '▼'
        apply()
      }
      cell.addEventListener('click', trigger)
      cell.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); trigger() }
      })
    })

    // ---- helpers -----------------------------------------------------------
    const cellText = (row, index) => (row.cells[index]?.textContent || '').trim()

    function compare(a, b) {
      const left = cellText(a, view.sortIndex)
      const right = cellText(b, view.sortIndex)
      const leftNumber = Number(left.replace(/[^0-9.-]/g, ''))
      const rightNumber = Number(right.replace(/[^0-9.-]/g, ''))
      const bothNumeric = left !== '' && right !== ''
        && !Number.isNaN(leftNumber) && !Number.isNaN(rightNumber)
        && /\d/.test(left) && /\d/.test(right) && !/[a-z]{3,}/i.test(left)
      if (bothNumeric) return (leftNumber - rightNumber) * view.direction
      const leftDate = Date.parse(left)
      const rightDate = Date.parse(right)
      if (!Number.isNaN(leftDate) && !Number.isNaN(rightDate) && /\d{4}|\d{1,2}\s\w{3}/.test(left)) {
        return (leftDate - rightDate) * view.direction
      }
      return left.localeCompare(right, undefined, { sensitivity: 'base' }) * view.direction
    }

    function apply() {
      let working = rows
      if (view.query) {
        working = working.filter(row => row.textContent.toLowerCase().includes(view.query))
      }
      if (view.sortIndex >= 0) working = [...working].sort(compare)

      const total = working.length
      const pageCount = pager ? Math.max(1, Math.ceil(total / view.size)) : 1
      if (view.page > pageCount) view.page = pageCount
      const start = pager ? (view.page - 1) * view.size : 0
      const visible = pager ? working.slice(start, start + view.size) : working

      tbody.replaceChildren(...visible)

      if (!total) {
        const blank = document.createElement('tr')
        blank.innerHTML = `<td colspan="${headers.length}" class="dt-blank">No rows match “${esc(view.query)}”.</td>`
        tbody.replaceChildren(blank)
      }

      if (status) {
        status.textContent = total === rows.length
          ? `${total} rows`
          : `${total} of ${rows.length} rows`
      }

      if (pager) {
        pager.innerHTML = `
          <button class="button ghost small" data-page="prev" ${view.page === 1 ? 'disabled' : ''}>← Prev</button>
          <span class="dt-pageinfo">Page ${view.page} of ${pageCount}</span>
          <button class="button ghost small" data-page="next" ${view.page === pageCount ? 'disabled' : ''}>Next →</button>`
        pager.querySelector('[data-page="prev"]')?.addEventListener('click', () => {
          if (view.page > 1) { view.page -= 1; apply() }
        })
        pager.querySelector('[data-page="next"]')?.addEventListener('click', () => {
          if (view.page < pageCount) { view.page += 1; apply() }
        })
      }
    }

    apply()
  })
}

function toggleTheme() {
  const dark = !document.documentElement.classList.contains('dark')
  document.documentElement.classList.toggle('dark', dark)
  localStorage.setItem(STORAGE_THEME, dark ? 'dark' : 'light')
  renderShell(); renderRouteContent()
}

async function updateNotificationCount() {
  try {
    const notifications = (await list('notifications')).filter(item => item.employee_id === state.user?.id && !item.is_read)
    const node = document.querySelector('#notification-count')
    if (node) node.innerHTML = notifications.length ? `<span class="notification-count">${notifications.length}</span>` : ''
  } catch { /* non-critical */ }
}

function closeModal() { modalRoot.innerHTML = '' }
function openModal({ title, description = '', body = '', footer = '', large = false, onReady }) {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop><section class="modal ${large ? 'large' : ''}" role="dialog" aria-modal="true"><header class="modal-header"><div><h2>${esc(title)}</h2>${description ? `<p>${esc(description)}</p>` : ''}</div><button class="icon-button modal-close" data-close-modal aria-label="Close">×</button></header><div class="modal-body">${body}</div>${footer ? `<footer class="modal-footer">${footer}</footer>` : ''}</section></div>`
  modalRoot.querySelector('[data-close-modal]')?.addEventListener('click', closeModal)
  modalRoot.querySelector('[data-modal-backdrop]')?.addEventListener('click', event => { if (event.target === event.currentTarget) closeModal() })
  onReady?.(modalRoot)
}


/** Click-to-browse plus drag-and-drop for any field declared as type 'file'. */
function bindFileDrops(root) {
  root.querySelectorAll('[data-file-drop]').forEach(zone => {
    const input = zone.querySelector('.file-input')
    const idle = zone.querySelector('.file-drop-idle')
    const chosen = zone.querySelector('.file-drop-chosen')
    const nameNode = zone.querySelector('.file-name')
    const sizeNode = zone.querySelector('.file-size')
    const clear = zone.querySelector('.file-clear')
    const MAX_BYTES = 20 * 1024 * 1024

    const show = file => {
      if (!file) { idle.hidden = false; chosen.hidden = true; zone.classList.remove('has-file'); return }
      nameNode.textContent = file.name
      sizeNode.textContent = file.size < 1024 * 1024
        ? `${Math.max(1, Math.round(file.size / 1024))} KB`
        : `${(file.size / 1024 / 1024).toFixed(1)} MB`
      idle.hidden = true; chosen.hidden = false; zone.classList.add('has-file')
    }

    const accept = file => {
      if (!file) return
      if (file.size > MAX_BYTES) {
        toast(`"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 20 MB.`, 'error', 'File too large')
        return
      }
      // Keep the File on the element rather than relying on assigning to
      // input.files, which needs DataTransfer and is not universally available.
      zone.pickedFile = file
      try {
        const transfer = new DataTransfer()
        transfer.items.add(file)
        input.files = transfer.files
      } catch { /* the element reference above is the source of truth */ }
      show(file)
    }

    zone.addEventListener('click', event => { if (event.target !== clear) input.click() })
    input.addEventListener('change', () => { zone.pickedFile = input.files?.[0] || null; show(zone.pickedFile) })
    clear?.addEventListener('click', event => {
      event.stopPropagation()
      input.value = ''
      zone.pickedFile = null
      show(null)
    })
    ;['dragenter', 'dragover'].forEach(type => zone.addEventListener(type, event => {
      event.preventDefault(); zone.classList.add('dragging')
    }))
    ;['dragleave', 'drop'].forEach(type => zone.addEventListener(type, event => {
      event.preventDefault(); zone.classList.remove('dragging')
    }))
    zone.addEventListener('drop', event => accept(event.dataTransfer?.files?.[0]))
  })
}

function fieldHtml(field, value = '') {
  const common = `name="${attr(field.name)}" id="form-${attr(field.name)}" ${field.required ? 'required' : ''} ${field.min !== undefined ? `min="${attr(field.min)}"` : ''} ${field.max !== undefined ? `max="${attr(field.max)}"` : ''} ${field.step !== undefined ? `step="${attr(field.step)}"` : ''}`
  let control = ''
  if (field.type === 'file') {
    control = `<div class="file-drop" data-file-drop="${attr(field.name)}">
      <input type="file" class="file-input" ${common} ${field.accept ? `accept="${attr(field.accept)}"` : ''} hidden />
      <div class="file-drop-idle">
        <span class="file-drop-icon">⭱</span>
        <strong>Choose a file</strong>
        <span>or drag and drop it here</span>
        <span class="file-drop-hint">${esc(field.help || 'Up to 20 MB')}</span>
      </div>
      <div class="file-drop-chosen" hidden>
        <span class="file-drop-icon">▤</span>
        <div><strong class="file-name"></strong><span class="file-size"></span></div>
        <button type="button" class="file-clear" aria-label="Remove file">×</button>
      </div>
    </div>${value ? `<div class="form-help">Currently attached: ${esc(String(value).split('/').pop())}</div>` : ''}`
    return `<div class="field ${field.span === 2 ? 'span-2' : ''}"><label>${esc(field.label)}${field.required ? ' *' : ''}</label>${control}</div>`
  }
  if (field.type === 'textarea') control = `<textarea class="textarea" ${common} placeholder="${attr(field.placeholder || '')}">${esc(value)}</textarea>`
  else if (field.type === 'select') control = `<select class="select" ${common}>${(field.options || []).map(option => { const obj = typeof option === 'string' ? { value: option, label: human(option) } : option; return `<option value="${attr(obj.value)}" ${String(obj.value) === String(value ?? '') ? 'selected' : ''}>${esc(obj.label)}</option>` }).join('')}</select>`
  else if (field.type === 'checkbox') control = `<label class="checkbox-row"><input type="checkbox" ${common} ${value ? 'checked' : ''} /> ${esc(field.checkboxLabel || field.label)}</label>`
  else control = `<input class="input" type="${attr(field.type || 'text')}" ${common} value="${attr(value)}" placeholder="${attr(field.placeholder || '')}" />`
  if (field.type === 'checkbox') return `<div class="field ${field.span === 2 ? 'span-2' : ''}">${control}${field.help ? `<div class="form-help">${esc(field.help)}</div>` : ''}</div>`
  return `<div class="field ${field.span === 2 ? 'span-2' : ''}"><label for="form-${attr(field.name)}">${esc(field.label)}${field.required ? ' *' : ''}</label>${control}${field.help ? `<div class="form-help">${esc(field.help)}</div>` : ''}</div>`
}

function openForm({ title, description = '', fields, values = {}, submitLabel = 'Save', large = false, onSubmit }) {
  const body = `<form id="modal-form"><div class="form-grid">${fields.map(field => fieldHtml(field, values[field.name] ?? field.default ?? '')).join('')}</div><div id="modal-form-error"></div></form>`
  const footer = `<button class="button secondary" data-close-modal>Cancel</button><button class="button" id="modal-submit">${esc(submitLabel)}</button>`
  openModal({ title, description, body, footer, large, onReady(root) {
    root.querySelectorAll('[data-close-modal]').forEach(button => button.addEventListener('click', closeModal))
    bindFileDrops(root)
    root.querySelector('#modal-submit')?.addEventListener('click', async () => {
      const form = root.querySelector('#modal-form')
      if (!form.reportValidity()) return
      const data = {}
      fields.forEach(field => {
        const node = form.elements[field.name]
        if (field.type === 'file') {
          const zone = form.querySelector(`[data-file-drop="${field.name}"]`)
          data[field.name] = zone?.pickedFile || node?.files?.[0] || null
          return
        }
        let value = field.type === 'checkbox' ? node.checked : node.value
        if (field.type === 'number') value = value === '' ? 0 : Number(value)
        if (field.transform) value = field.transform(value)
        data[field.name] = value
      })
      const submit = root.querySelector('#modal-submit')
      const errorBox = root.querySelector('#modal-form-error')
      submit.disabled = true
      submit.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span> Saving...'
      try { await onSubmit(data); closeModal() }
      catch (error) { console.error(error); errorBox.innerHTML = `<div class="error-box" style="margin-top:15px">${esc(error.message)}</div>`; submit.disabled = false; submit.textContent = submitLabel }
    })
  } })
}

function tableHtml(columns, rows, actions = null) {
  if (!rows.length) return empty()
  return `<div class="table-wrap"><table><thead><tr>${columns.map(column => `<th>${esc(column.label)}</th>`).join('')}${actions ? '<th>Actions</th>' : ''}</tr></thead><tbody>${rows.map(row => `<tr>${columns.map(column => `<td>${column.render ? column.render(row[column.key], row) : esc(row[column.key] ?? '-')}</td>`).join('')}${actions ? `<td><div class="row-actions">${actions(row)}</div></td>` : ''}</tr>`).join('')}</tbody></table></div>`
}

function filterRows(rows, query, fields) {
  if (!query) return rows
  const normalized = query.toLowerCase()
  return rows.filter(row => fields.some(field => String(row[field] ?? '').toLowerCase().includes(normalized)))
}

async function withPageLoad(loader) {
  try { await loader() }
  catch (error) {
    console.error(error)
    setPage(`${pageHeader('Unable to load this page', 'The request failed while reading application data.')}<div class="card card-pad"><div class="error-box"><strong>${esc(error.message || 'Unknown error')}</strong><br/><br/>Check Supabase table names, the workforce schema, RLS policies and the browser Network tab.</div><div style="margin-top:16px">${button('Try again', 'retry-page', 'secondary')}</div></div>`)
    document.querySelector('[data-action="retry-page"]')?.addEventListener('click', renderRouteContent)
  }
}

async function renderDashboard() {
  const [tasks, reports, attendance, announcements, leave] = await Promise.all([
    list('tasks'), list('reports'), list('attendance'), list('announcements'), list('leave_requests')
  ])
  const mineTasks = isManager() || isHR() ? tasks : tasks.filter(item => item.assigned_to === state.user.id)
  const mineReports = isManager() || isHR() ? reports : reports.filter(item => item.employee_id === state.user.id)
  const mineAttendance = attendance.filter(item => item.employee_id === state.user.id)
  const todayAttendance = mineAttendance.find(item => item.attendance_date === today())
  const pendingTasks = mineTasks.filter(item => !['completed','cancelled'].includes(item.status))
  const dueSoon = pendingTasks.filter(item => item.due_date && item.due_date <= today()).length
  const submittedReports = mineReports.filter(item => ['submitted','under_review','resubmitted'].includes(item.status)).length
  const pendingLeave = leave.filter(item => ownOrManage(item.employee_id) && ['submitted','manager_approved'].includes(item.status)).length
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening'

  setPage(`
    ${pageHeader('Dashboard', `Welcome back, ${state.user.full_name}. Here is your workforce overview.`)}
    <section class="card hero-card">
      <h2>${greeting}, ${esc(state.user.full_name.split(' ')[0])}.</h2>
      <p>${todayAttendance?.clock_in_at ? `You clocked in at ${formatTime(todayAttendance.clock_in_at)}. Keep your tasks and daily report updated before signing out.` : 'Start your workday by clocking in, reviewing assigned tasks and checking company announcements.'}</p>
      <div class="hero-actions">${button(todayAttendance?.clock_in_at ? 'Open attendance' : 'Clock in now', 'dashboard-attendance', 'secondary')}${button('Submit daily report', 'dashboard-report', 'secondary')}${button('View tasks', 'dashboard-tasks', 'secondary')}</div>
    </section>
    <div class="grid grid-4" style="margin-top:18px">
      ${stat('Open Tasks', pendingTasks.length, '✓', `${dueSoon} due today or overdue`)}
      ${stat('Reports in Review', submittedReports, '▤', `${mineReports.length} total reports`)}
      ${stat('Today Attendance', todayAttendance?.clock_out_at ? 'Completed' : todayAttendance?.clock_in_at ? 'Clocked in' : 'Not started', '◷', todayAttendance?.clock_in_at ? formatTime(todayAttendance.clock_in_at) : 'Clock in required')}
      ${stat('Pending Leave', pendingLeave, '▧', 'Awaiting review or approval')}
    </div>
    <div class="grid grid-2" style="margin-top:18px">
      ${card('Priority tasks', pendingTasks.slice(0, 5).map(task => `<div class="list-item"><div class="list-item-main"><h3>${esc(task.task_code)} · ${esc(task.title)}</h3><p>${esc(task.project_name || task.department_name || '')} · Due ${formatDate(task.due_date)}</p><div style="margin-top:10px">${progress(task.progress)}</div></div>${badge(task.priority)}</div>`).join('') || empty('No open tasks.'), `<button class="button ghost small" data-route="/tasks">View all</button>`)}
      ${card('Quick actions', `<div class="quick-grid"><button class="quick-action" data-route="/attendance"><span>◷</span>Attendance</button><button class="quick-action" data-action="new-report"><span>▤</span>Daily report</button><button class="quick-action" data-action="new-leave"><span>▧</span>Apply leave</button><button class="quick-action" data-route="/profile"><span>◌</span>My profile</button></div>`)}
    </div>
    <div class="grid grid-2" style="margin-top:18px">
      ${card('Recent announcements', announcements.slice(0, 4).map(item => `<div class="list-item"><div class="list-item-main"><h3>${esc(item.title)}</h3><p>${esc(item.message)}</p></div>${badge(item.priority)}</div>`).join('') || empty('No announcements.'))}
      ${card('Recent reports', mineReports.slice().sort((a,b) => String(b.report_date).localeCompare(String(a.report_date))).slice(0,5).map(item => `<div class="list-item"><div class="list-item-main"><h3>${formatDate(item.report_date)} · ${esc(item.project_name || 'General work')}</h3><p>${esc(item.work_completed || 'No summary')}</p></div>${badge(item.status)}</div>`).join('') || empty('No daily reports.'))}
    </div>`)

  document.querySelectorAll('[data-route]').forEach(node => node.addEventListener('click', () => { const nav = document.querySelector('.sidebar-nav'); if (nav) state.sidebarScrollTop = nav.scrollTop; go(node.dataset.route) }))
  document.querySelector('[data-action="dashboard-attendance"]')?.addEventListener('click', () => go('/attendance'))
  document.querySelector('[data-action="dashboard-report"]')?.addEventListener('click', () => { go('/reports'); setTimeout(openReportForm, 250) })
  document.querySelector('[data-action="dashboard-tasks"]')?.addEventListener('click', () => go('/tasks'))
  document.querySelector('[data-action="new-report"]')?.addEventListener('click', openReportForm)
  document.querySelector('[data-action="new-leave"]')?.addEventListener('click', openLeaveForm)
}

/** True when this account may record attendance for other people. */
function canManageAttendance() {
  return state.user.role === 'super_admin' || isHR() || can('attendance.manage')
}

async function renderAttendance({ manage = false, corrections = false } = {}) {
  const [records, employees, correctionRows] = await Promise.all([list('attendance'), list('employees'), list('attendance_corrections')])
  if (corrections) return renderAttendanceCorrections(correctionRows, employees)
  const visible = manage ? records : records.filter(item => item.employee_id === state.user.id)
  const enriched = visible.map(row => ({ ...row, employee_name: row.employee_name || employees.find(item => item.id === row.employee_id)?.full_name || 'Employee' }))
  const todayRecord = records.find(item => item.employee_id === state.user.id && item.attendance_date === today())
  const running = todayRecord?.clock_in_at && !todayRecord?.clock_out_at
  const title = manage ? 'Attendance Management' : 'Attendance'
  const description = manage
    ? 'Clock employees in and out, and review attendance records.'
    : 'Your attendance record. Clocking is handled by your administrator.'

  setPage(`
    ${pageHeader(title, description, manage ? button('Export CSV', 'export-attendance', 'secondary') : button('Request correction', 'attendance-correction', 'secondary'))}
    ${!manage ? `<section class="card clock-card">
      <div id="live-clock" class="clock-time">--:--:--</div>
      <div class="clock-date">${formatDate(today())}</div>
      <div class="clock-status">${badge(todayRecord?.clock_out_at ? 'Completed' : running ? 'Clocked in' : 'Not started')}</div>
      ${todayRecord?.clock_in_at
        ? `<p class="form-help" style="margin-top:18px">Clock in: ${formatTime(todayRecord.clock_in_at)}${todayRecord.clock_out_at ? ` · Clock out: ${formatTime(todayRecord.clock_out_at)}` : ''}${todayRecord.marked_by_name ? `<br/>Recorded by ${esc(todayRecord.marked_by_name)}` : ''}</p>`
        : `<p class="form-help" style="margin-top:18px">You have not been clocked in today.</p>`}
      <div class="info-box" style="margin-top:16px;text-align:left">Attendance is recorded by your administrator, not by you. If today's entry is wrong or missing, use <strong>Request correction</strong> above and it will be reviewed.</div>
    </section>` : ''}
    ${manage ? `<section class="card" id="clock-console" style="margin-top:0"><div class="card-head"><h2>Clock console — ${esc(formatDate(today()))}</h2><input class="input" id="roster-search" placeholder="Search employee..." style="max-width:240px" autocomplete="off" /></div><div class="card-body"><div id="roster-body">${loadingCard('Loading roster...')}</div></div></section>` : ''}
    <div class="grid grid-4" style="margin-top:18px">
      ${stat('Records', enriched.length, '◷', manage ? 'Visible attendance entries' : 'Your attendance entries')}
      ${stat('Present', enriched.filter(item => String(item.status).toLowerCase() === 'present').length, '✓', 'Marked present')}
      ${stat('Late', enriched.filter(item => Number(item.late_minutes || 0) > 0).length, '!', 'Late arrivals')}
      ${stat('Average Hours', enriched.length ? (enriched.reduce((sum,item) => sum + Number(item.net_minutes || 0), 0) / enriched.length / 60).toFixed(1) : '0.0', '◎', 'Net hours per record')}
    </div>
    <section class="card" style="margin-top:18px"><div class="card-head"><h2>Attendance history</h2></div><div class="card-body">${tableHtml([
      ...(manage ? [{ key: 'employee_name', label: 'Employee', render: value => `<strong>${esc(value)}</strong>` }] : []),
      { key: 'attendance_date', label: 'Date', render: value => formatDate(value) },
      { key: 'clock_in_at', label: 'Clock in', render: value => formatTime(value) },
      { key: 'clock_out_at', label: 'Clock out', render: value => formatTime(value) },
      { key: 'net_minutes', label: 'Net hours', render: value => hours(value) },
      { key: 'work_mode', label: 'Work mode' },
      ...(manage ? [{ key: 'marked_by_name', label: 'Recorded by', render: value => value ? esc(value) : '<span class="table-secondary">—</span>' }] : []),
      { key: 'status', label: 'Status', render: value => badge(value) }
    ], enriched.sort((a,b) => String(b.attendance_date).localeCompare(String(a.attendance_date))))}</div></section>`)

  const clock = document.querySelector('#live-clock')
  if (state.liveClockTimer) { clearInterval(state.liveClockTimer); state.liveClockTimer = null }
  if (clock) {
    const update = () => {
      if (!document.body.contains(clock)) { clearInterval(state.liveClockTimer); state.liveClockTimer = null; return }
      clock.textContent = new Date().toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:true })
    }
    update(); state.liveClockTimer = setInterval(update, 1000)
  }
  document.querySelector('[data-action="attendance-correction"]')?.addEventListener('click', () => openCorrectionForm(todayRecord))
  document.querySelector('[data-action="export-attendance"]')?.addEventListener('click', () => exportCsv('attendance.csv', enriched))
  if (manage) {
    await renderClockConsole(records, employees)
    document.querySelector('#roster-search')?.addEventListener('input', paintRoster)
  }
}

/**
 * Admin clock console: every active employee with today's state and the
 * matching action. This is the only place attendance can be recorded.
 */
async function renderClockConsole(records, employees) {
  const host = document.querySelector('#roster-body')
  if (!host) return

  if (!canManageAttendance()) {
    host.innerHTML = `<div class="info-box">Your role cannot record attendance. Ask a Super Admin for the <strong>attendance.manage</strong> permission.</div>`
    return
  }

  let roster = []
  try {
    const rows = await repository.rpc('attendance_roster', {})
    if (Array.isArray(rows)) roster = rows
    else throw new Error('unexpected response')
  } catch (error) {
    const text = String(error?.message || '') + String(error?.details?.code || '')
    if (!/PGRST202|PGRST203|does not exist|Not Found|404/i.test(text)) {
      host.innerHTML = `<div class="error-box">${esc(error.message || 'Could not load the roster')}</div>`
      return
    }
    // SQL not applied yet — build the same view from what we already have.
    roster = employees
      // Supabase exposes account_status; the demo dataset uses status.
      .filter(row => ['active', 'on_leave'].includes(
        String(row.account_status ?? row.status ?? 'active').toLowerCase().replace(/\s+/g, '_')
      ))
      .map(row => {
        const record = records.find(item => item.employee_id === row.id && item.attendance_date === today())
        return {
          employee_id: row.id, employee_code: row.employee_id, full_name: row.full_name,
          department_name: row.department_name || 'Unassigned',
          designation_title: row.designation_name || 'Employee',
          work_mode: row.work_mode, record_id: record?.id,
          clock_in_at: record?.clock_in_at, clock_out_at: record?.clock_out_at,
          net_minutes: record?.net_minutes, status: record?.status || 'Not started',
          marked_by_name: record?.marked_by_name
        }
      })
      .sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)))
  }

  state.attendanceRoster = roster
  paintRoster()
}

function paintRoster() {
  const host = document.querySelector('#roster-body')
  if (!host) return
  const query = String(document.querySelector('#roster-search')?.value || '').trim().toLowerCase()
  const rows = (state.attendanceRoster || []).filter(row =>
    !query || [row.full_name, row.employee_code, row.department_name].some(field => String(field || '').toLowerCase().includes(query))
  )

  const clockedIn = (state.attendanceRoster || []).filter(row => row.clock_in_at && !row.clock_out_at).length
  const done = (state.attendanceRoster || []).filter(row => row.clock_out_at).length
  const notStarted = (state.attendanceRoster || []).filter(row => !row.clock_in_at).length

  host.innerHTML = `
    <div class="roster-summary">
      <span><strong>${notStarted}</strong> not started</span>
      <span><strong>${clockedIn}</strong> clocked in</span>
      <span><strong>${done}</strong> completed</span>
    </div>
    ${rows.length ? `<div class="roster-list">${rows.map(row => {
      const running = row.clock_in_at && !row.clock_out_at
      const finished = !!row.clock_out_at
      return `<div class="roster-row ${running ? 'running' : ''} ${finished ? 'finished' : ''}">
        <div class="msg-avatar">${esc(initials(row.full_name))}</div>
        <div class="roster-main">
          <strong>${esc(row.full_name)}</strong>
          <span>${esc(row.employee_code || '')} · ${esc(row.designation_title || 'Employee')} · ${esc(row.department_name || '')}</span>
        </div>
        <div class="roster-times">
          ${row.clock_in_at ? `<span title="Clock in">In ${esc(formatTime(row.clock_in_at))}</span>` : '<span class="table-secondary">Not started</span>'}
          ${row.clock_out_at ? `<span title="Clock out">Out ${esc(formatTime(row.clock_out_at))}</span>` : ''}
          ${finished && row.net_minutes != null ? `<span class="roster-hours">${esc(hours(row.net_minutes))}</span>` : ''}
        </div>
        <div class="roster-actions">
          ${!row.clock_in_at ? button('Clock in', `roster-in:${row.employee_id}`, 'success small') : ''}
          ${running ? button('Clock out', `roster-out:${row.employee_id}`, 'danger small') : ''}
          ${finished ? '<span class="badge success">Completed</span>' : ''}
        </div>
      </div>`
    }).join('')}</div>` : empty(query ? `No employee matches “${esc(query)}”.` : 'No active employees found.')}`

  document.querySelectorAll('[data-action^="roster-in:"]').forEach(node =>
    node.addEventListener('click', () => adminClock('in', node.dataset.action.split(':')[1], node)))
  document.querySelectorAll('[data-action^="roster-out:"]').forEach(node =>
    node.addEventListener('click', () => adminClock('out', node.dataset.action.split(':')[1], node)))
}

async function adminClock(mode, employeeId, node) {
  const row = (state.attendanceRoster || []).find(item => item.employee_id === employeeId)
  if (!row) return
  const label = node.textContent
  node.disabled = true
  node.textContent = mode === 'in' ? 'Clocking in...' : 'Clocking out...'
  try {
    if (mode === 'in') {
      await repository.rpc('admin_clock_in', { p_employee_id: employeeId, p_work_mode: row.work_mode || null })
      toast(`${row.full_name} clocked in.`, 'success')
    } else {
      await repository.rpc('admin_clock_out', { p_employee_id: employeeId })
      toast(`${row.full_name} clocked out.`, 'success')
    }
    renderRouteContent()
  } catch (error) {
    node.disabled = false
    node.textContent = label
    const text = String(error?.message || '') + String(error?.details?.code || '')
    if (/PGRST202|PGRST203|does not exist|Not Found|404/i.test(text)) {
      toast('Run supabase/setup/11_ADMIN_ONLY_ATTENDANCE.sql in the Supabase SQL editor to enable admin clocking.', 'error', 'Attendance SQL not applied')
    } else {
      toast(explainDbError(error, 'attendance'), 'error', 'Could not record attendance')
    }
  }
}

function renderAttendanceCorrections(rows, employees) {
  const enriched = rows.map(row => ({ ...row, employee_name: row.employee_name || employees.find(item => item.id === row.employee_id)?.full_name || 'Employee' }))
  setPage(`${pageHeader('Attendance Corrections', 'Review employee attendance correction requests.')}
    <section class="card"><div class="card-body">${tableHtml([
      { key: 'employee_name', label: 'Employee', render: value => `<strong>${esc(value)}</strong>` },
      { key: 'attendance_date', label: 'Date', render: formatDate },
      { key: 'requested_clock_in', label: 'Requested in', render: formatDateTime },
      { key: 'requested_clock_out', label: 'Requested out', render: formatDateTime },
      { key: 'reason', label: 'Reason' },
      { key: 'status', label: 'Status', render: badge }
    ], enriched, row => row.status === 'Pending' ? `${button('Approve', `approve-correction:${row.id}`, 'success small')}${button('Reject', `reject-correction:${row.id}`, 'danger small')}` : '')}</div></section>`)
  document.querySelectorAll('[data-action^="approve-correction"],[data-action^="reject-correction"]').forEach(buttonEl => buttonEl.addEventListener('click', async () => {
    const [action,id] = buttonEl.dataset.action.split(':')
    try { await repository.update('attendance_corrections', id, { status: action.startsWith('approve') ? 'Approved' : 'Rejected', reviewed_by: state.user.id, reviewed_at: nowIso(), updated_at: nowIso() }); toast('Correction reviewed.'); renderRouteContent() }
    catch (error) { toast(error.message, 'error') }
  }))
}

async function renderTasks({ workload = false } = {}) {
  const [tasks, employees, projects] = await Promise.all([list('tasks'), list('employees'), list('projects')])
  const visible = workload || isManager() || isHR() ? tasks : tasks.filter(item => item.assigned_to === state.user.id)
  const title = workload ? 'Team Workload' : 'My Tasks'
  const actions = can('tasks.assign') || ['super_admin','department_manager','team_leader'].includes(state.user.role) ? button('Create task', 'new-task') : ''
  setPage(`${pageHeader(title, workload ? 'Review task allocation and progress across your team.' : 'Track assigned work, progress and deadlines.', actions)}
    <div class="grid grid-4">
      ${stat('Total Tasks', visible.length, '✓', 'Visible task records')}
      ${stat('In Progress', visible.filter(item => item.status === 'in_progress').length, '◷', 'Currently active')}
      ${stat('Under Review', visible.filter(item => item.status === 'under_review').length, '☑', 'Awaiting approval')}
      ${stat('Completed', visible.filter(item => item.status === 'completed').length, '◎', 'Finished tasks')}
    </div>
    <section class="card" style="margin-top:18px"><div class="card-body">
      <div class="toolbar"><div class="toolbar-left"><input id="task-search" class="input toolbar-search" placeholder="Search tasks..." /><select id="task-status-filter" class="select"><option value="">All statuses</option>${['not_started','in_progress','on_hold','blocked','under_review','completed','reopened','cancelled'].map(v=>`<option value="${v}">${human(v)}</option>`).join('')}</select></div><div class="toolbar-right">${button('Export CSV','export-tasks','secondary small')}</div></div>
      <div id="task-table">${taskTable(visible)}</div>
    </div></section>`)

  const rerender = () => {
    const query = document.querySelector('#task-search')?.value || ''
    const status = document.querySelector('#task-status-filter')?.value || ''
    const filtered = filterRows(visible, query, ['task_code','title','assigned_to_name','project_name','department_name']).filter(item => !status || item.status === status)
    document.querySelector('#task-table').innerHTML = taskTable(filtered)
    bindTaskRowActions(tasks, employees, projects)
  }
  document.querySelector('#task-search')?.addEventListener('input', rerender)
  document.querySelector('#task-status-filter')?.addEventListener('change', rerender)
  document.querySelector('[data-action="new-task"]')?.addEventListener('click', () => openTaskForm(null, employees, projects, tasks))
  document.querySelector('[data-action="export-tasks"]')?.addEventListener('click', () => exportCsv('tasks.csv', visible))
  bindTaskRowActions(tasks, employees, projects)
}

function taskTable(rows) {
  return tableHtml([
    { key: 'title', label: 'Task', render: (value,row) => `<span class="table-primary">${esc(row.task_code)} · ${esc(value)}</span><span class="table-secondary">${esc(row.project_name || row.department_name || '')}</span>` },
    { key: 'assigned_to_name', label: 'Assigned To', render: value => `<strong>${esc(value || '-')}</strong>` },
    { key: 'priority', label: 'Priority', render: badge },
    { key: 'status', label: 'Status', render: badge },
    { key: 'due_date', label: 'Due', render: formatDate },
    { key: 'progress', label: 'Progress', render: value => `<div style="min-width:120px">${progress(value)}<span class="table-secondary">${Number(value||0)}%</span></div>` }
  ], rows, row => `${button('View', `view-task:${row.id}`, 'secondary small')}${(can('tasks.assign') || row.assigned_to === state.user.id) ? button('Update', `edit-task:${row.id}`, 'small') : ''}`)
}

function bindTaskRowActions(tasks, employees, projects) {
  document.querySelectorAll('[data-action^="view-task:"]').forEach(node => node.addEventListener('click', () => {
    const task = tasks.find(item => item.id === node.dataset.action.split(':')[1]); if (task) openTaskDetail(task)
  }))
  document.querySelectorAll('[data-action^="edit-task:"]').forEach(node => node.addEventListener('click', () => {
    const task = tasks.find(item => item.id === node.dataset.action.split(':')[1]); if (task) openTaskForm(task, employees, projects, tasks)
  }))
}

function openTaskDetail(task) {
  openModal({ title: `${task.task_code} · ${task.title}`, description: `${task.project_name || task.department_name || ''} · Due ${formatDate(task.due_date)}`, large: true,
    body: `<div class="detail-grid">
      <div class="detail-block"><label>Status</label><div>${badge(task.status)}</div></div><div class="detail-block"><label>Priority</label><div>${badge(task.priority)}</div></div>
      <div class="detail-block"><label>Assigned to</label><div>${esc(task.assigned_to_name || '-')}</div></div><div class="detail-block"><label>Assigned by</label><div>${esc(task.assigned_by_name || '-')}</div></div>
      <div class="detail-block span-2"><label>Description</label><div>${esc(task.description || '-')}</div></div><div class="detail-block"><label>Estimated hours</label><div>${esc(task.estimated_hours || 0)}h</div></div><div class="detail-block"><label>Actual hours</label><div>${esc(task.actual_hours || 0)}h</div></div>
      <div class="detail-block"><label>Start date</label><div>${formatDate(task.start_date)}</div></div><div class="detail-block"><label>Due date</label><div>${formatDate(task.due_date)}</div></div>
    </div><div style="margin-top:18px"><label style="font-size:12px;font-weight:800;color:var(--muted)">Progress ${Number(task.progress||0)}%</label><div style="margin-top:8px">${progress(task.progress)}</div></div>`,
    footer: `<button class="button secondary" data-close-modal>Close</button>`, onReady(root){ root.querySelectorAll('[data-close-modal]').forEach(btn=>btn.addEventListener('click',closeModal)) }
  })
}

function openTaskForm(task, employees, projects, allTasks) {
  const managerEdit = can('tasks.assign') || ['super_admin','department_manager','team_leader'].includes(state.user.role)
  const employeeOptions = [{value:'',label:'Select employee'}, ...employees.filter(e=>['active','on_leave'].includes(e.status || e.account_status)).map(e=>({value:e.id,label:`${e.full_name} (${e.employee_id})`}))]
  const projectOptions = [{value:'',label:'No project'}, ...projects.map(p=>({value:p.id,label:p.project_name}))]
  const fields = [
    { name:'title',label:'Task title',required:true,span:2 }, { name:'description',label:'Description',type:'textarea',required:true,span:2 },
    { name:'assigned_to',label:'Assigned employee',type:'select',options:employeeOptions,required:true }, { name:'project_id',label:'Project',type:'select',options:projectOptions },
    { name:'priority',label:'Priority',type:'select',options:['low','medium','high','urgent'],required:true }, { name:'status',label:'Status',type:'select',options:['not_started','in_progress','on_hold','blocked','under_review','completed','reopened','cancelled'],required:true },
    { name:'start_date',label:'Start date',type:'date',required:true }, { name:'due_date',label:'Due date',type:'date',required:true },
    { name:'estimated_hours',label:'Estimated hours',type:'number',min:0,step:.25 }, { name:'actual_hours',label:'Actual hours',type:'number',min:0,step:.25 },
    { name:'progress',label:'Progress %',type:'number',min:0,max:100 }, { name:'client_name',label:'Client name' }
  ]
  if (!managerEdit) fields.splice(0,4)
  openForm({ title: task ? 'Update task' : 'Create task', description: task ? task.task_code : 'Assign work to an employee.', fields,
    values: task || { title:'',description:'',assigned_to:state.user.id,project_id:'',priority:'medium',status:'not_started',start_date:today(),due_date:today(),estimated_hours:0,actual_hours:0,progress:0,client_name:'' },
    large:true, submitLabel:task?'Update task':'Create task', onSubmit: async data => {
      if (managerEdit) {
        const assigned = employees.find(e=>e.id===data.assigned_to)
        const project = projects.find(p=>p.id===data.project_id)
        Object.assign(data,{ assigned_to_name:assigned?.full_name || '', department_id:assigned?.department_id || state.user.department_id || null, department_name:assigned?.department_name || state.user.department_name || '', project_name:project?.project_name || '', assigned_by:task?.assigned_by || state.user.id, assigned_by_name:task?.assigned_by_name || state.user.full_name, updated_at:nowIso() })
      }
      if (task) await repository.update('tasks',task.id,data)
      else {
        const nextNo = 1000 + allTasks.length + 1
        await repository.create('tasks',{ ...data, task_code:`TSK-${nextNo}`, labels:[],checklist:[],reference_links:[],approval_required:true,created_at:nowIso(),updated_at:nowIso() })
      }
      toast(task?'Task updated.':'Task created.'); renderRouteContent()
    }
  })
}

async function renderReports({ review = false } = {}) {
  const [reports, projects] = await Promise.all([list('reports'), list('projects')])
  const canReview = review || can('reports.review') || ['super_admin','department_manager','team_leader'].includes(state.user.role)
  const visible = canReview ? reports : reports.filter(item => item.employee_id === state.user.id)
  setPage(`${pageHeader(review?'Report Review':'Daily Reports', review?'Review submitted employee reports.':'Submit your daily work update and track approvals.', review?'':button('Submit report','new-report'))}
    <div class="grid grid-4">
      ${stat('Total Reports',visible.length,'▤','Visible report entries')}
      ${stat('Submitted',visible.filter(r=>['submitted','under_review','resubmitted'].includes(r.status)).length,'◷','Awaiting review')}
      ${stat('Approved',visible.filter(r=>r.status==='approved').length,'✓','Accepted reports')}
      ${stat('Changes Requested',visible.filter(r=>r.status==='changes_requested').length,'↻','Needs resubmission')}
    </div>
    <section class="card" style="margin-top:18px"><div class="card-body"><div class="toolbar"><div class="toolbar-left"><input id="report-search" class="input toolbar-search" placeholder="Search reports..." /></div><div class="toolbar-right">${button('Export CSV','export-reports','secondary small')}</div></div><div id="report-table">${reportTable(visible,canReview)}</div></div></section>`)
  document.querySelector('[data-action="new-report"]')?.addEventListener('click',()=>openReportForm(null,projects))
  document.querySelector('[data-action="export-reports"]')?.addEventListener('click',()=>exportCsv('daily-reports.csv',visible))
  document.querySelector('#report-search')?.addEventListener('input',event=>{ const rows=filterRows(visible,event.target.value,['employee_name','department_name','project_name','work_completed','report_date']); document.querySelector('#report-table').innerHTML=reportTable(rows,canReview); bindReportActions(reports,projects,canReview) })
  bindReportActions(reports,projects,canReview)
}

function reportTable(rows,canReview) {
  return tableHtml([
    {key:'report_date',label:'Date',render:formatDate},
    ...(canReview?[{key:'employee_name',label:'Employee',render:value=>`<strong>${esc(value)}</strong>`}]:[]),
    {key:'project_name',label:'Project',render:value=>esc(value||'General work')},
    {key:'productive_hours',label:'Hours',render:value=>`${Number(value||0).toFixed(1)}h`},
    {key:'work_completed',label:'Summary',render:value=>`<span class="table-primary">${esc(String(value||'').slice(0,70))}${String(value||'').length>70?'…':''}</span>`},
    {key:'status',label:'Status',render:badge}
  ],rows,row=>`${button('View',`view-report:${row.id}`,'secondary small')}${!canReview && ['draft','changes_requested'].includes(row.status)?button('Edit',`edit-report:${row.id}`,'small'):''}${canReview && ['submitted','under_review','resubmitted'].includes(row.status)?button('Review',`review-report:${row.id}`,'success small'):''}`)
}

function bindReportActions(reports,projects,canReview){
  document.querySelectorAll('[data-action^="view-report:"]').forEach(node=>node.addEventListener('click',()=>{const r=reports.find(x=>x.id===node.dataset.action.split(':')[1]);if(r)openReportDetail(r,canReview)}))
  document.querySelectorAll('[data-action^="edit-report:"]').forEach(node=>node.addEventListener('click',()=>{const r=reports.find(x=>x.id===node.dataset.action.split(':')[1]);if(r)openReportForm(r,projects)}))
  document.querySelectorAll('[data-action^="review-report:"]').forEach(node=>node.addEventListener('click',()=>{const r=reports.find(x=>x.id===node.dataset.action.split(':')[1]);if(r)openReportReview(r)}))
}

async function openReportForm(report=null,projects=null){
  projects ||= await list('projects')
  openForm({title:report?'Edit daily report':'Submit daily report',description:`${state.user.department_name} department`,large:true,submitLabel:report?'Update report':'Submit report',
    fields:[
      {name:'report_date',label:'Report date',type:'date',required:true},{name:'project_name',label:'Project',type:'select',options:[{value:'',label:'No project'},...projects.map(p=>({value:p.project_name,label:p.project_name}))]},
      {name:'work_completed',label:'Work completed today',type:'textarea',required:true,span:2},{name:'work_in_progress',label:'Work in progress',type:'textarea'},{name:'pending_work',label:'Pending work',type:'textarea'},
      {name:'blockers',label:'Blockers',type:'textarea'},{name:'support_required',label:'Support required',type:'textarea'},{name:'tomorrow_plan',label:'Tomorrow plan',type:'textarea',required:true,span:2},
      {name:'productive_hours',label:'Productive hours',type:'number',min:0,max:24,step:.25},{name:'external_links',label:'External links',placeholder:'Comma-separated links'},
      {name:'additional_comments',label:'Additional comments',type:'textarea',span:2}
    ],values:report||{report_date:today(),project_name:'',work_completed:'',work_in_progress:'',pending_work:'',blockers:'',support_required:'',tomorrow_plan:'',productive_hours:0,external_links:'',additional_comments:''},
    onSubmit:async data=>{
      data.external_links=String(data.external_links||'').split(',').map(x=>x.trim()).filter(Boolean)
      Object.assign(data,{employee_id:state.user.id,employee_name:state.user.full_name,department_name:state.user.department_name,status:report?.status==='changes_requested'?'resubmitted':'submitted',task_ids:report?.task_ids||[],department_data:report?.department_data||{},updated_at:nowIso()})
      if(report)await repository.update('reports',report.id,data);else await repository.create('reports',{...data,created_at:nowIso()})
      toast(report?'Report updated and submitted.':'Daily report submitted.');renderRouteContent()
    }})
}

function openReportDetail(report,canReview){
  const blocks=[['Work completed',report.work_completed],['Work in progress',report.work_in_progress],['Pending work',report.pending_work],['Blockers',report.blockers],['Support required',report.support_required],['Tomorrow plan',report.tomorrow_plan]]
  openModal({title:'Daily report details',description:`${report.employee_name} · ${formatDate(report.report_date)}`,large:true,
    body:`<div class="detail-grid"><div class="detail-block"><label>Department</label><div>${esc(report.department_name)}</div></div><div class="detail-block"><label>Project</label><div>${esc(report.project_name||'-')}</div></div><div class="detail-block"><label>Productive hours</label><div>${esc(report.productive_hours)}h</div></div><div class="detail-block"><label>Status</label><div>${badge(report.status)}</div></div>${blocks.map(([l,v])=>`<div class="detail-block"><label>${esc(l)}</label><div>${esc(v||'-')}</div></div>`).join('')}</div>${report.manager_comment?`<div class="warning-box" style="margin-top:16px"><strong>Manager comment:</strong> ${esc(report.manager_comment)}</div>`:''}`,
    footer:`<button class="button secondary" data-close-modal>Close</button>${canReview&&['submitted','under_review','resubmitted'].includes(report.status)?`<button class="button success" data-review-from-detail>Review</button>`:''}`,
    onReady(root){root.querySelectorAll('[data-close-modal]').forEach(b=>b.addEventListener('click',closeModal));root.querySelector('[data-review-from-detail]')?.addEventListener('click',()=>{closeModal();openReportReview(report)})}
  })
}

function openReportReview(report){
  openForm({title:'Review daily report',description:`${report.employee_name} · ${formatDate(report.report_date)}`,fields:[
    {name:'status',label:'Decision',type:'select',options:['approved','changes_requested','rejected'],required:true},{name:'manager_comment',label:'Manager comment',type:'textarea',required:true,span:2},
    {name:'quality_rating',label:'Quality rating (1-5)',type:'number',min:1,max:5},{name:'productivity_rating',label:'Productivity rating (1-5)',type:'number',min:1,max:5}
  ],values:{status:'approved',manager_comment:report.manager_comment||'',quality_rating:report.quality_rating||4,productivity_rating:report.productivity_rating||4},submitLabel:'Save review',onSubmit:async data=>{
    await repository.update('reports',report.id,{...data,reviewer_id:state.user.id,review_date:nowIso(),updated_at:nowIso()});toast('Report review saved.');renderRouteContent()
  }})
}


/**
 * My Projects — what an admin or manager assigned to this employee.
 * Shows the manager's plan (start / target) alongside the employee's own
 * timeline (when they actually began and submitted), because those are
 * different things and only the first was ever recorded before.
 */
async function renderMyProjects() {
  setPage(`${pageHeader('My Projects', 'Projects assigned to you, with the full brief and your work timeline.')}${loadingCard('Loading your projects...')}`)

  let projects = []
  let usingFallback = false
  try {
    const rows = await repository.rpc('my_projects', {})
    if (!Array.isArray(rows)) throw new Error('unexpected response')
    projects = rows
  } catch (error) {
    const text = String(error?.message || '') + String(error?.details?.code || '')
    if (!/PGRST202|PGRST203|does not exist|Not Found|404/i.test(text)) {
      setPage(`${pageHeader('My Projects', 'Projects assigned to you.')}<section class="card card-pad"><div class="error-box">${esc(error.message || 'Could not load your projects')}</div></section>`)
      return
    }
    // SQL not applied yet — RLS already limits the table to this employee.
    usingFallback = true
    const rows = await list('projects')
    projects = rows
      .filter(row => row.assigned_employee_id === state.user.id)
      .map(row => ({
        ...row,
        assigned_by_name: row.project_manager_name || 'Administrator',
        days_planned: row.start_date && row.target_delivery_date
          ? Math.round((new Date(row.target_delivery_date) - new Date(row.start_date)) / 86400000) : null,
        days_remaining: row.target_delivery_date && !row.employee_completed_at
          ? Math.round((new Date(row.target_delivery_date) - new Date()) / 86400000) : null,
        is_overdue: row.target_delivery_date && new Date(row.target_delivery_date) < new Date()
          && !row.employee_completed_at && !['Completed', 'Cancelled'].includes(row.status)
      }))
  }

  const active = projects.filter(row => !row.employee_completed_at)
  const submitted = projects.filter(row => row.employee_completed_at)
  const overdue = projects.filter(row => row.is_overdue)
  const notStarted = projects.filter(row => !row.employee_started_at && !row.employee_completed_at)

  setPage(`
    ${pageHeader('My Projects', 'Projects assigned to you, with the full brief and your work timeline.', button('Refresh', 'refresh-my-projects', 'secondary'))}
    ${usingFallback ? `<section class="card card-pad" style="margin-bottom:16px"><div class="info-box">Running in limited mode. Run <code>supabase/setup/13_MY_PROJECTS.sql</code> to enable the start/submit buttons and worked-days tracking.</div></section>` : ''}
    <div class="grid grid-4">
      ${stat('Assigned', projects.length, '▤', 'Projects given to you')}
      ${stat('Not started', notStarted.length, '○', 'Waiting for you to begin')}
      ${stat('In progress', active.filter(row => row.employee_started_at).length, '◐', 'You are working on these')}
      ${stat('Overdue', overdue.length, '!', 'Past the target date')}
    </div>
    ${projects.length ? `<div class="project-list">${projects.map(projectCardHtml).join('')}</div>`
      : `<section class="card card-pad" style="margin-top:18px">${empty('No projects have been assigned to you yet. Your manager or admin assigns them from the Projects page.')}</section>`}
    ${submitted.length ? `<p class="form-help" style="margin-top:16px">${submitted.length} project${submitted.length > 1 ? 's' : ''} submitted for review. Your manager sets the final status.</p>` : ''}`)

  document.querySelector('[data-action="refresh-my-projects"]')?.addEventListener('click', renderMyProjects)
  document.querySelectorAll('[data-action^="project-start:"]').forEach(node =>
    node.addEventListener('click', () => projectAction('start', node.dataset.action.split(':')[1], node)))
  document.querySelectorAll('[data-action^="project-submit:"]').forEach(node =>
    node.addEventListener('click', () => openProjectSubmitForm(projects.find(row => row.id === node.dataset.action.split(':')[1]))))
  document.querySelectorAll('[data-action^="project-brief:"]').forEach(node =>
    node.addEventListener('click', () => openMyProjectDetail(projects.find(row => row.id === node.dataset.action.split(':')[1]))))
}

function projectCardHtml(project) {
  const started = !!project.employee_started_at
  const done = !!project.employee_completed_at
  const stage = done ? 'done' : started ? 'active' : 'pending'
  const remaining = project.days_remaining

  const timeline = [
    ['Assigned', project.created_at ? formatDate(project.created_at) : '-', true],
    ['Planned start', formatDate(project.start_date), !!project.start_date],
    ['You started', started ? formatDateTime(project.employee_started_at) : 'Not yet', started],
    ['Target delivery', formatDate(project.target_delivery_date), !!project.target_delivery_date],
    ['You submitted', done ? formatDateTime(project.employee_completed_at) : 'Not yet', done]
  ]

  return `<article class="card project-card ${stage}">
    <div class="project-head">
      <div>
        <span class="table-secondary">${esc(project.project_code || '')} · ${esc(project.client_name || '')}</span>
        <h2>${esc(project.project_name)}</h2>
        <span class="project-assigner">Assigned by ${esc(project.assigned_by_name || 'Administrator')}</span>
      </div>
      <div class="project-badges">
        ${badge(project.status)}
        ${badge(project.priority)}
        ${project.is_overdue ? '<span class="badge danger">Overdue</span>' : ''}
      </div>
    </div>

    ${project.description ? `<p class="project-desc">${esc(project.description)}</p>` : ''}

    <div class="project-timeline">
      ${timeline.map(([label, value, filled]) => `<div class="tl-step ${filled ? 'filled' : ''}">
        <span class="tl-dot"></span>
        <span class="tl-label">${esc(label)}</span>
        <span class="tl-value">${esc(value)}</span>
      </div>`).join('')}
    </div>

    <div class="project-meta">
      ${project.days_planned != null ? `<span><strong>${project.days_planned}</strong> days planned</span>` : ''}
      ${project.days_worked != null ? `<span><strong>${project.days_worked}</strong> days worked</span>` : ''}
      ${!done && remaining != null ? `<span class="${remaining < 0 ? 'overdue-text' : ''}"><strong>${Math.abs(remaining)}</strong> days ${remaining < 0 ? 'overdue' : 'remaining'}</span>` : ''}
    </div>

    ${project.employee_note ? `<div class="project-note"><strong>Your submission note</strong><p>${esc(project.employee_note)}</p></div>` : ''}

    <div class="row-actions">
      ${button('Full brief', `project-brief:${project.id}`, 'secondary small')}
      ${!started && !done ? button('Start working', `project-start:${project.id}`, 'success small') : ''}
      ${started && !done ? button('Submit for review', `project-submit:${project.id}`, 'small') : ''}
      ${done ? '<span class="badge success">Submitted for review</span>' : ''}
    </div>
  </article>`
}

function openMyProjectDetail(project) {
  if (!project) return
  const block = (label, value) => `<div class="detail-block"><label>${esc(label)}</label><div>${value}</div></div>`
  const link = url => url ? `<a href="${attr(url)}" target="_blank" rel="noopener">${esc(url)}</a>` : '-'
  openModal({
    title: project.project_name,
    description: `${project.project_code || ''} · ${project.client_name || ''}`,
    large: true,
    body: `<div class="detail-grid">
      ${block('Status', badge(project.status))}
      ${block('Priority', badge(project.priority))}
      ${block('Assigned by', esc(project.assigned_by_name || '-'))}
      ${block('Department', esc(project.department_name || '-'))}
      ${block('Planned start', esc(formatDate(project.start_date)))}
      ${block('Target delivery', esc(formatDate(project.target_delivery_date)))}
      ${block('You started', project.employee_started_at ? esc(formatDateTime(project.employee_started_at)) : 'Not started yet')}
      ${block('You submitted', project.employee_completed_at ? esc(formatDateTime(project.employee_completed_at)) : 'Not submitted yet')}
      ${block('Marked complete by manager', esc(formatDate(project.actual_completion_date)))}
      ${block('Days worked', project.days_worked != null ? String(project.days_worked) : '-')}
    </div>
    <div class="detail-grid" style="margin-top:16px">
      ${block('Description', esc(project.description || '-'))}
      ${block('Scope', esc(project.scope || '-'))}
    </div>
    <div class="detail-grid" style="margin-top:16px">
      ${block('Demo link', link(project.demo_link))}
      ${block('Production link', link(project.production_link))}
      ${block('Repository', link(project.git_repository))}
    </div>
    ${project.employee_note ? `<div class="info-box" style="margin-top:16px"><strong>Your submission note:</strong><br/>${esc(project.employee_note)}</div>` : ''}`,
    footer: `<button class="button secondary" data-close-modal>Close</button>`,
    onReady(root) { root.querySelectorAll('[data-close-modal]').forEach(b => b.addEventListener('click', closeModal)) }
  })
}

function openProjectSubmitForm(project) {
  if (!project) return
  openForm({
    title: 'Submit for review',
    description: `Tell your manager what you finished on "${project.project_name}". They set the final status.`,
    fields: [{ name: 'note', label: 'Handover note', type: 'textarea', span: 2, placeholder: 'What is done, what is pending, anything the reviewer should know...' }],
    values: { note: '' },
    submitLabel: 'Submit for review',
    onSubmit: async data => {
      await repository.rpc('mark_project_completed', { p_project_id: project.id, p_note: data.note || null })
      toast('Submitted for review. Your manager has been notified.', 'success')
      renderMyProjects()
    }
  })
}

async function projectAction(mode, projectId, node) {
  const label = node.textContent
  node.disabled = true
  node.textContent = 'Working...'
  try {
    if (mode === 'start') {
      await repository.rpc('mark_project_started', { p_project_id: projectId })
      toast('Marked as started. Your manager has been notified.', 'success')
    }
    renderMyProjects()
  } catch (error) {
    node.disabled = false
    node.textContent = label
    const text = String(error?.message || '') + String(error?.details?.code || '')
    if (/PGRST202|PGRST203|does not exist|Not Found|404/i.test(text)) {
      toast('Run supabase/setup/13_MY_PROJECTS.sql in the Supabase SQL editor to enable this.', 'error', 'Project tracking SQL not applied')
    } else {
      toast(explainDbError(error, 'this project'), 'error', 'Could not update the project')
    }
  }
}

async function renderProjects() {
  const [projects,employees]=await Promise.all([list('projects'),list('employees')])
  const canManage=state.user.role==='super_admin'||isHR()||isManager()
  setPage(`${pageHeader('Projects','Only explicitly assigned employees can see their projects. Admin/HR retain oversight.',canManage?button('Create project','new-project'):'')}
    <div class="grid grid-3">${projects.map(project=>`<article class="card card-pad"><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px"><div><span class="table-secondary">${esc(project.project_code)}</span><h2 style="margin:5px 0 0;font-size:18px">${esc(project.project_name)}</h2></div>${badge(project.status)}</div><p style="color:var(--muted);font-size:12px;line-height:1.6">${esc(project.description||'No description')}</p><div class="detail-grid" style="margin-top:16px"><div class="detail-block"><label>Client</label><div>${esc(project.client_name||'-')}</div></div><div class="detail-block"><label>Assigned employee</label><div>${esc(employees.find(e=>e.id===project.assigned_employee_id)?.full_name||project.project_manager_name||'-')}</div></div><div class="detail-block"><label>Target date</label><div>${formatDate(project.target_delivery_date)}</div></div><div class="detail-block"><label>Priority</label><div>${badge(project.priority)}</div></div></div><div class="row-actions" style="margin-top:16px">${button('View details',`view-project:${project.id}`,'secondary small')}${canManage?button('Edit',`edit-project:${project.id}`,'small'):''}</div></article>`).join('')||empty('No projects assigned to you.')}</div>`)
  document.querySelector('[data-action="new-project"]')?.addEventListener('click',()=>openProjectForm(null,employees,projects))
  document.querySelectorAll('[data-action^="view-project:"]').forEach(node=>node.addEventListener('click',()=>{const p=projects.find(x=>x.id===node.dataset.action.split(':')[1]);if(p)openProjectDetail(p,employees)}))
  document.querySelectorAll('[data-action^="edit-project:"]').forEach(node=>node.addEventListener('click',()=>{const p=projects.find(x=>x.id===node.dataset.action.split(':')[1]);if(p)openProjectForm(p,employees,projects)}))
}

function openProjectDetail(project,employees){
  const assigned=employees.find(e=>e.id===project.assigned_employee_id)?.full_name||'-'
  openModal({title:project.project_name,description:`${project.project_code} · ${project.client_name}`,large:true,body:`<div class="detail-grid"><div class="detail-block"><label>Status</label><div>${badge(project.status)}</div></div><div class="detail-block"><label>Priority</label><div>${badge(project.priority)}</div></div><div class="detail-block"><label>Assigned employee</label><div>${esc(assigned)}</div></div><div class="detail-block"><label>Manager</label><div>${esc(project.project_manager_name||'-')}</div></div><div class="detail-block"><label>Start date</label><div>${formatDate(project.start_date)}</div></div><div class="detail-block"><label>Target delivery</label><div>${formatDate(project.target_delivery_date)}</div></div><div class="detail-block"><label>Description</label><div>${esc(project.description||'-')}</div></div><div class="detail-block"><label>Scope</label><div>${esc(project.scope||'-')}</div></div><div class="detail-block"><label>Repository</label><div>${esc(project.git_repository||'-')}</div></div></div>`,footer:`<button class="button secondary" data-close-modal>Close</button>`,onReady(root){root.querySelectorAll('[data-close-modal]').forEach(b=>b.addEventListener('click',closeModal))}})
}

function openProjectForm(project,employees,projects){
  const employeeOptions=[{value:'',label:'Select employee'},...employees.filter(e=>['active','on_leave'].includes(e.account_status||e.status||'active')).map(e=>({value:e.id,label:`${e.full_name} · ${e.department_name||''}`}))]
  openForm({title:project?'Edit project':'Create project',description:'Assign this project to one specific employee. Other employees cannot read it.',large:true,fields:[
    {name:'project_name',label:'Project name',required:true},{name:'client_name',label:'Client name',required:true},{name:'assigned_employee_id',label:'Assigned employee',type:'select',options:employeeOptions,required:true},{name:'department_name',label:'Department'},
    {name:'start_date',label:'Start date',type:'date',required:true},{name:'target_delivery_date',label:'Target delivery date',type:'date',required:true},{name:'status',label:'Status',type:'select',options:['Planning','Requirement Gathering','Development','Internal Testing','Client Review','Changes Requested','Completed','On Hold','Cancelled']},{name:'priority',label:'Priority',type:'select',options:['Low','Medium','High','Urgent']},
    {name:'actual_completion_date',label:'Actual completion date',type:'date'},{name:'payment_status',label:'Payment status'},
    {name:'description',label:'Description',type:'textarea',span:2},{name:'scope',label:'Scope',type:'textarea',span:2},{name:'git_repository',label:'Git repository'},{name:'demo_link',label:'Demo link'}
  ],values:project||{project_name:'',client_name:'',assigned_employee_id:'',department_name:'',start_date:today(),target_delivery_date:today(),status:'Planning',priority:'Medium',description:'',scope:'',payment_status:'Pending',git_repository:'',demo_link:'',actual_completion_date:''},submitLabel:project?'Update project':'Create private project',onSubmit:async data=>{
    for(const key of Object.keys(data)) if(data[key]==='') delete data[key]
    const employee=employees.find(e=>e.id===data.assigned_employee_id)
    Object.assign(data,{project_manager_id:state.user.id,project_manager_name:state.user.full_name,department_id:employee?.department_id||null,department_name:employee?.department_name||data.department_name||'',team_member_ids:[data.assigned_employee_id],updated_at:nowIso()})
    if(project) await repository.update('projects',project.id,data)
    else await repository.create('projects',{...data,project_code:`PRJ-${Date.now().toString().slice(-7)}`,created_by:state.user.id,created_at:nowIso()})
    toast(project?'Project updated.':'Private project assigned.');renderRouteContent()
  }})
}

async function renderLeave({manage=false}={}){
  const [rows,employees]=await Promise.all([list('leave_requests'),list('employees')])
  const canManage=manage||can('leave.manage')||isManager()||isHR()
  const visible=canManage?rows:rows.filter(r=>r.employee_id===state.user.id)
  setPage(`${pageHeader(manage?'Leave Management':'Leave',manage?'Review and manage employee leave requests.':'Apply for leave and track approval status.',manage?'':button('Apply for leave','new-leave'))}
    <div class="grid grid-4">${stat('Requests',visible.length,'▧','Visible leave records')}${stat('Pending',visible.filter(r=>['submitted','manager_approved'].includes(r.status)).length,'◷','Awaiting decision')}${stat('Approved',visible.filter(r=>['manager_approved','hr_approved'].includes(r.status)).length,'✓','Approved requests')}${stat('Rejected',visible.filter(r=>String(r.status).includes('rejected')).length,'×','Rejected requests')}</div>
    <section class="card" style="margin-top:18px"><div class="card-body">${tableHtml([
      ...(canManage?[{key:'employee_name',label:'Employee',render:value=>`<strong>${esc(value)}</strong>`}]:[]),{key:'leave_type',label:'Leave type'},{key:'start_date',label:'From',render:formatDate},{key:'end_date',label:'To',render:formatDate},{key:'number_of_days',label:'Days'},{key:'reason',label:'Reason'},{key:'status',label:'Status',render:badge}
    ],visible,row=>`${button('View',`view-leave:${row.id}`,'secondary small')}${canManage&&['submitted','manager_approved'].includes(row.status)?button('Review',`review-leave:${row.id}`,'success small'):''}`)}</div></section>`)
  document.querySelector('[data-action="new-leave"]')?.addEventListener('click',openLeaveForm)
  document.querySelectorAll('[data-action^="view-leave:"]').forEach(node=>node.addEventListener('click',()=>{const r=rows.find(x=>x.id===node.dataset.action.split(':')[1]);if(r)openLeaveDetail(r)}))
  document.querySelectorAll('[data-action^="review-leave:"]').forEach(node=>node.addEventListener('click',()=>{const r=rows.find(x=>x.id===node.dataset.action.split(':')[1]);if(r)openLeaveReview(r)}))
}

function openLeaveForm(){
  openForm({title:'Apply for leave',description:'Submit leave dates, reason and handover details.',fields:[
    {name:'leave_type',label:'Leave type',type:'select',options:['Casual Leave','Sick Leave','Earned Leave','Work From Home','Unpaid Leave'],required:true},{name:'start_date',label:'Start date',type:'date',required:true},{name:'end_date',label:'End date',type:'date',required:true},{name:'contact_during_leave',label:'Contact during leave'},{name:'reason',label:'Reason',type:'textarea',required:true,span:2},{name:'handover_details',label:'Handover details',type:'textarea',span:2}
  ],values:{leave_type:'Casual Leave',start_date:today(),end_date:today(),contact_during_leave:state.user.mobile_number||'',reason:'',handover_details:''},submitLabel:'Submit leave request',onSubmit:async data=>{
    const start=new Date(data.start_date),end=new Date(data.end_date);if(end<start)throw new Error('End date cannot be before start date.')
    data.number_of_days=Math.floor((end-start)/86400000)+1
    await repository.create('leave_requests',{...data,employee_id:state.user.id,employee_name:state.user.full_name,status:'submitted',created_at:nowIso()});toast('Leave request submitted.');renderRouteContent()
  }})
}

function openLeaveDetail(row){
  openModal({title:`${row.leave_type} request`,description:`${row.employee_name} · ${formatDate(row.start_date)} to ${formatDate(row.end_date)}`,body:`<div class="detail-grid"><div class="detail-block"><label>Status</label><div>${badge(row.status)}</div></div><div class="detail-block"><label>Number of days</label><div>${esc(row.number_of_days)}</div></div><div class="detail-block"><label>Reason</label><div>${esc(row.reason)}</div></div><div class="detail-block"><label>Handover</label><div>${esc(row.handover_details||'-')}</div></div><div class="detail-block"><label>Manager comment</label><div>${esc(row.manager_comment||'-')}</div></div><div class="detail-block"><label>HR comment</label><div>${esc(row.hr_comment||'-')}</div></div></div>`,footer:`<button class="button secondary" data-close-modal>Close</button>`,onReady(root){root.querySelectorAll('[data-close-modal]').forEach(b=>b.addEventListener('click',closeModal))}})
}

function openLeaveReview(row){
  const hr=isHR()
  openForm({title:'Review leave request',description:`${row.employee_name} · ${row.leave_type}`,fields:[{name:'decision',label:'Decision',type:'select',options:['approve','reject'],required:true},{name:'comment',label:'Review comment',type:'textarea',span:2}],values:{decision:'approve',comment:''},submitLabel:'Save decision',onSubmit:async data=>{
    const status=hr?(data.decision==='approve'?'hr_approved':'hr_rejected'):(data.decision==='approve'?'manager_approved':'manager_rejected')
    const patch={status,updated_at:nowIso()};patch[hr?'hr_comment':'manager_comment']=data.comment
    patch[hr?'hr_reviewed_by':'manager_reviewed_by']=state.user.id
    patch[hr?'hr_reviewed_at':'manager_reviewed_at']=nowIso()
    await repository.update('leave_requests',row.id,patch);toast('Leave request reviewed.');renderRouteContent()
  }})
}

async function renderEmployees({teamOnly=false}={}){
  const [employees,departments,designations,roles]=await Promise.all([list('employees'),list('departments'),list('designations'),list('roles')])
  const enrichedEmployees=employees.map(employee=>({
    ...employee,
    department_name:departments.find(item=>item.id===employee.department_id)?.name||employee.department_name||'Unassigned',
    designation_name:designations.find(item=>item.id===employee.designation_id)?.title||employee.designation_name||'Employee',
    role:roles.find(item=>item.id===employee.role_id)?.code||employee.role||employee.role_code||'employee',
    status:employee.account_status||employee.status||'active'
  }))
  let visible=teamOnly?enrichedEmployees.filter(e=>e.department_id===state.user.department_id||e.reporting_manager_id===state.user.id||e.id===state.user.id):enrichedEmployees
  setPage(`${pageHeader(teamOnly?'Team Directory':'Employees',teamOnly?'Employees in your team and department.':'Manage employee profiles, roles and account status.',!teamOnly&&can('employees.manage')?button('Add employee','new-employee'):'')}
    <div class="grid grid-4">${stat('Employees',visible.length,'♟','Visible employee records')}${stat('Active',visible.filter(e=>['active','on_leave'].includes(e.status||e.account_status)).length,'✓','Active accounts')}${stat('Departments',new Set(visible.map(e=>e.department_name||e.department_id).filter(Boolean)).size,'▦','Represented departments')}${stat('Remote / Hybrid',visible.filter(e=>/remote|home|hybrid/i.test(e.work_mode||'')).length,'⌂','Flexible work mode')}</div>
    <section class="card" style="margin-top:18px"><div class="card-body"><div class="toolbar"><div class="toolbar-left"><input id="employee-search" class="input toolbar-search" placeholder="Search employees..." /></div><div class="toolbar-right">${button('Export CSV','export-employees','secondary small')}</div></div><div id="employee-table">${employeeTable(visible,!teamOnly)}</div></div></section>`)
  const rerender=()=>{const rows=filterRows(visible,document.querySelector('#employee-search').value,['full_name','employee_id','company_email','department_name','designation_name']);document.querySelector('#employee-table').innerHTML=employeeTable(rows,!teamOnly);bindEmployeeActions(enrichedEmployees,departments,designations,roles)}
  document.querySelector('#employee-search')?.addEventListener('input',rerender)
  document.querySelector('[data-action="new-employee"]')?.addEventListener('click',()=>openEmployeeForm(null,departments,designations,roles,employees))
  document.querySelector('[data-action="export-employees"]')?.addEventListener('click',()=>exportCsv('employees.csv',visible))
  bindEmployeeActions(enrichedEmployees,departments,designations,roles)
}

function employeeTable(rows,canEdit){return tableHtml([
  {key:'full_name',label:'Employee',render:(v,r)=>`<span class="table-primary">${esc(v)}</span><span class="table-secondary">${esc(r.employee_id)} · ${esc(r.company_email)}</span>`},{key:'department_name',label:'Department'},{key:'designation_name',label:'Designation'},{key:'role',label:'Role',render:badge},{key:'work_mode',label:'Work mode'},{key:'status',label:'Status',render:badge}
],rows,row=>`${button('View',`view-employee:${row.id}`,'secondary small')}${row.id!==state.user?.id?button('Message',`message-employee:${row.id}`,'ghost small'):''}${canEdit&&can('employees.manage')?button('Edit',`edit-employee:${row.id}`,'small'):''}`)}

function bindEmployeeActions(employees,departments,designations,roles){
  document.querySelectorAll('[data-action^="message-employee:"]').forEach(n=>n.addEventListener('click',async()=>{
    const id=n.dataset.action.split(':')[1]
    try{const mod=messaging();if(!mod.contactsLoaded)await mod.primeContacts();mod.openCompose(null,id)}
    catch(error){toast(error.message||'Unable to open the message composer','error')}
  }))
  document.querySelectorAll('[data-action^="view-employee:"]').forEach(n=>n.addEventListener('click',()=>{const e=employees.find(x=>x.id===n.dataset.action.split(':')[1]);if(e)openEmployeeDetail(e)}))
  document.querySelectorAll('[data-action^="edit-employee:"]').forEach(n=>n.addEventListener('click',()=>{const e=employees.find(x=>x.id===n.dataset.action.split(':')[1]);if(e)openEmployeeForm(e,departments,designations,roles,employees)}))
}

function openEmployeeDetail(e){openModal({title:e.full_name,description:`${e.employee_id} · ${e.designation_name||''}`,large:true,body:`<div class="profile-hero" style="padding:0 0 20px">${avatarHtml(e,'profile-large')}<div class="profile-details"><h2>${esc(e.full_name)}</h2><p>${esc(e.company_email)}</p></div>${badge(e.status||e.account_status)}</div><div class="detail-grid"><div class="detail-block"><label>Department</label><div>${esc(e.department_name||'-')}</div></div><div class="detail-block"><label>Designation</label><div>${esc(e.designation_name||'-')}</div></div><div class="detail-block"><label>Role</label><div>${badge(e.role||e.role_code)}</div></div><div class="detail-block"><label>Mobile</label><div>${esc(e.mobile_number||'-')}</div></div><div class="detail-block"><label>Joining date</label><div>${formatDate(e.joining_date)}</div></div><div class="detail-block"><label>Work mode</label><div>${esc(e.work_mode||'-')}</div></div><div class="detail-block"><label>Work location</label><div>${esc(e.work_location||'-')}</div></div><div class="detail-block"><label>Skills</label><div>${esc(Array.isArray(e.skills)?e.skills.join(', '):e.skills||'-')}</div></div></div>
  <section style="margin-top:22px"><h3 style="font-size:13px;text-transform:uppercase;letter-spacing:.5px;color:var(--muted);margin:0 0 10px">Work history</h3><div id="detail-work-history">${loadingCard('Loading project record...')}</div></section>`,
  footer:`<button class="button secondary" data-close-modal>Close</button><button class="button" id="detail-experience" disabled>Experience record</button>`,
  onReady(root){
    root.querySelectorAll('[data-close-modal]').forEach(b=>b.addEventListener('click',closeModal))
    // Loaded after the dialog opens so the record appears without a second click.
    loadWorkHistory(e.id).then(({history,summary,ready})=>{
      const host=root.querySelector('#detail-work-history')
      if(!host)return
      host.innerHTML=`${experienceStatsHtml(summary,history)}<div style="margin-top:16px">${workHistoryTableHtml(history)}</div>${summary?.tenure_text?`<p class="form-help" style="margin-top:12px">Total service: <strong>${esc(summary.tenure_text)}</strong>${summary.client_list?` · Clients: ${esc(summary.client_list)}`:''}</p>`:''}${!ready?`<div class="info-box" style="margin-top:12px">Run <code>supabase/setup/14_WORK_HISTORY.sql</code> for tenure and client totals.</div>`:''}`
      const button=root.querySelector('#detail-experience')
      if(button){
        button.disabled=false
        button.addEventListener('click',()=>openExperienceCertificate(summary,history,e))
      }
    }).catch(error=>{
      const host=root.querySelector('#detail-work-history')
      if(host)host.innerHTML=`<div class="error-box">${esc(error.message||'Could not load work history')}</div>`
    })
  }})}

function openEmployeeForm(e,departments,designations,roles,employees){
  const baseFields=[
    {name:'employee_id',label:'Employee ID',placeholder:'Leave blank to auto-generate',help:'For new employees this can be left blank. The secure admin function generates an ID automatically.'},
    {name:'full_name',label:'Full name',required:true},{name:'company_email',label:'Company email',type:'email',required:true},{name:'mobile_number',label:'Mobile number'},
    {name:'department_id',label:'Department',type:'select',options:[{value:'',label:'Unassigned'},...departments.map(d=>({value:d.id,label:d.name}))],required:true},{name:'designation_id',label:'Designation',type:'select',options:[{value:'',label:'Unassigned'},...designations.map(d=>({value:d.id,label:d.title}))],required:true},
    {name:'role_id',label:'Role',type:'select',options:roles.map(r=>({value:r.id,label:r.name})),required:true},{name:'account_status',label:'Account status',type:'select',options:['active','suspended','on_leave','resigned','terminated','deactivated']},
    {name:'joining_date',label:'Joining date',type:'date',required:true},{name:'work_mode',label:'Work mode',type:'select',options:['Office','Hybrid','Work From Home','Client Location','Field Work']},{name:'work_location',label:'Work location'},{name:'current_address',label:'Current address'},
    {name:'reporting_manager_id',label:'Reporting manager',type:'select',options:[{value:'',label:'None'},...employees.map(x=>({value:x.id,label:x.full_name}))]},
    {name:'skills',label:'Skills',span:2,placeholder:'Comma-separated skills'}
  ]
  if(!e) baseFields.splice(3,0,{name:'password',label:'Temporary password',type:'password',required:true,help:'Minimum 8 characters. Employee can later reset the password.'})
  openForm({title:e?'Edit employee':'Add employee',description:e?'Update employee profile and access status.':'Admin creates both Supabase Auth login and employee profile securely. No Auth UUID is required.',large:true,fields:baseFields,
    values:{...(e||{employee_id:'',full_name:'',company_email:'',mobile_number:'',department_id:'',designation_id:'',role_id:roles.find(r=>r.code==='employee')?.id||'',account_status:'active',joining_date:today(),work_mode:'Office',work_location:'Yavatmal',current_address:'',reporting_manager_id:'',skills:''}),account_status:e?.account_status||e?.status||'active',skills:Array.isArray(e?.skills)?e.skills.join(', '):(e?.skills||'')},submitLabel:e?'Update employee':'Create employee + login',onSubmit:async data=>{
      const dept=departments.find(d=>d.id===data.department_id),des=designations.find(d=>d.id===data.designation_id),role=roles.find(r=>r.id===data.role_id)
      data.skills=String(data.skills||'').split(',').map(x=>x.trim()).filter(Boolean)
      if(e){
        delete data.password
        await repository.update('employees',e.id,{...data,updated_at:nowIso()})
        toast('Employee updated.')
      }else{
        const response=await repository.adminCreateEmployee(data)
        toast(`Employee created: ${response?.employee?.employee_id || data.employee_id || data.company_email}`)
      }
      renderRouteContent()
    }})
}

async function renderPerformance(){
  const [tasks,reports,attendance,employees]=await Promise.all([list('tasks'),list('reports'),list('attendance'),list('employees')])
  const managerView=isManager()||isHR()
  const visibleTasks=managerView?tasks:tasks.filter(t=>t.assigned_to===state.user.id)
  const visibleReports=managerView?reports:reports.filter(r=>r.employee_id===state.user.id)
  const visibleAttendance=managerView?attendance:attendance.filter(a=>a.employee_id===state.user.id)
  const completed=visibleTasks.filter(t=>t.status==='completed').length
  const completion=visibleTasks.length?Math.round(completed/visibleTasks.length*100):0
  const avgProgress=visibleTasks.length?Math.round(visibleTasks.reduce((s,t)=>s+Number(t.progress||0),0)/visibleTasks.length):0
  const avgHours=visibleReports.length?(visibleReports.reduce((s,r)=>s+Number(r.productive_hours||0),0)/visibleReports.length).toFixed(1):'0.0'
  const approved=visibleReports.length?Math.round(visibleReports.filter(r=>r.status==='approved').length/visibleReports.length*100):0
  const bars=[
    {label:'Task progress',value:avgProgress},{label:'Completion',value:completion},{label:'Report approval',value:approved},{label:'Attendance',value:Math.min(100,visibleAttendance.length*10)}
  ]
  const employeeRows=employees.map(emp=>{
    const empTasks=tasks.filter(t=>t.assigned_to===emp.id),empReports=reports.filter(r=>r.employee_id===emp.id)
    return {...emp,task_completion:empTasks.length?Math.round(empTasks.filter(t=>t.status==='completed').length/empTasks.length*100):0,report_count:empReports.length,avg_hours:empReports.length?(empReports.reduce((s,r)=>s+Number(r.productive_hours||0),0)/empReports.length).toFixed(1):'0.0'}
  })
  setPage(`${pageHeader('Performance',managerView?'Review team productivity and reporting indicators.':'Review your productivity and completion indicators.')}
    <div class="grid grid-4">${stat('Task Completion',`${completion}%`,'✓','Completed vs total tasks')}${stat('Average Progress',`${avgProgress}%`,'◎','Across visible tasks')}${stat('Report Approval',`${approved}%`,'▤','Approved daily reports')}${stat('Average Productive Hours',avgHours,'◷','Per daily report')}</div>
    <div class="grid grid-2" style="margin-top:18px">${card('Performance overview',`<div class="chart-bars">${bars.map(item=>`<div class="chart-bar-wrap"><div class="chart-bar" style="height:${Math.max(8,item.value*1.8)}px" title="${item.value}%"></div><strong style="font-size:11px">${item.value}%</strong><span class="chart-label">${esc(item.label)}</span></div>`).join('')}</div>`)}${managerView?card('Employee performance',tableHtml([{key:'full_name',label:'Employee',render:v=>`<strong>${esc(v)}</strong>`},{key:'department_name',label:'Department'},{key:'task_completion',label:'Task completion',render:v=>`${progress(v)}<span class="table-secondary">${v}%</span>`},{key:'report_count',label:'Reports'},{key:'avg_hours',label:'Avg hours',render:v=>`${v}h`}],employeeRows)):card('Improvement focus',`<div class="list"><div class="list-item"><div><h3>Complete open tasks</h3><p>Update progress regularly and submit completion proof where required.</p></div></div><div class="list-item"><div><h3>Submit reports on time</h3><p>Daily reporting helps managers remove blockers and plan workload.</p></div></div><div class="list-item"><div><h3>Maintain attendance</h3><p>Clock in and out accurately, then request corrections when needed.</p></div></div></div>`)}</div>`)
}

async function renderAnnouncements(){
  const rows=await list('announcements')
  const canManage=isHR()||state.user.role==='super_admin'
  setPage(`${pageHeader('Announcements','Company-wide updates and important notices.',canManage?button('New announcement','new-announcement'):'')}
    <div class="grid grid-auto">${rows.sort((a,b)=>String(b.publish_date).localeCompare(String(a.publish_date))).map(item=>`<article class="card card-pad"><div style="display:flex;align-items:start;justify-content:space-between;gap:12px"><div><span class="table-secondary">${esc(item.category||'General')} · ${formatDate(item.publish_date)}</span><h2 style="margin:6px 0 0;font-size:18px">${esc(item.title)}</h2></div>${badge(item.priority)}</div><p style="color:var(--muted);line-height:1.65;font-size:12px">${esc(item.message)}</p><span class="table-secondary">Posted by ${esc(item.created_by_name||'ITCYBER')}</span></article>`).join('')||empty('No announcements found.')}</div>`)
  document.querySelector('[data-action="new-announcement"]')?.addEventListener('click',()=>openForm({title:'Create announcement',description:'Publish an update to employees.',fields:[{name:'title',label:'Title',required:true,span:2},{name:'message',label:'Message',type:'textarea',required:true,span:2},{name:'category',label:'Category'},{name:'priority',label:'Priority',type:'select',options:['normal','high','urgent']},{name:'audience',label:'Audience',type:'select',options:['All Employees','Department','Managers']},{name:'expiry_date',label:'Expiry date',type:'date'}],values:{title:'',message:'',category:'General',priority:'normal',audience:'All Employees',expiry_date:''},submitLabel:'Publish announcement',onSubmit:async data=>{await repository.create('announcements',{...data,publish_date:today(),created_by_name:state.user.full_name,read_confirmation_required:false,read_by:[]});toast('Announcement published.');renderRouteContent()}}))
}

let messagingModule = null
function messaging() {
  if (!messagingModule) {
    messagingModule = createMessaging({
      repository, state, esc, attr, initials, formatDateTime, formatTime,
      pageHeader, button, badge, empty, toast, openModal, closeModal, setPage,
      isHR, list, nowIso,
      onUnreadChange: updateMessageCount
    })
  }
  return messagingModule
}

async function renderMessages() {
  await messaging().renderPage()
}

async function updateMessageCount() {
  try {
    const count = await messaging().unreadCount()
    document.querySelectorAll('[data-message-count]').forEach(node => {
      node.innerHTML = count ? `<span class="notification-count">${count > 99 ? '99+' : count}</span>` : ''
    })
    const navBadge = document.querySelector('[data-route="/messages"] .nav-badge')
    if (navBadge) navBadge.textContent = count ? String(count) : ''
  } catch { /* non-critical */ }
}

async function renderNotifications(){
  const rows=(await list('notifications')).filter(n=>n.employee_id===state.user.id).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))
  setPage(`${pageHeader('Notifications','Your latest alerts and activity updates.',rows.some(n=>!n.is_read)?button('Mark all read','mark-all-read','secondary'):'')}
    <section class="card"><div class="card-body"><div class="list">${rows.map(item=>`<div class="list-item" style="${item.is_read?'opacity:.72':''}"><div class="list-item-main"><h3>${item.is_read?'○':'●'} ${esc(item.title)}</h3><p>${esc(item.message)}</p><span class="table-secondary">${formatDateTime(item.created_at)}</span></div><div class="row-actions">${item.link?button('Open',`open-notification:${item.id}`,'secondary small'):''}${!item.is_read?button('Mark read',`read-notification:${item.id}`,'small'):''}</div></div>`).join('')||empty('No notifications.')}</div></div></section>`)
  document.querySelector('[data-action="mark-all-read"]')?.addEventListener('click',async()=>{try{for(const row of rows.filter(n=>!n.is_read))await repository.update('notifications',row.id,{is_read:true});toast('All notifications marked as read.');renderRouteContent()}catch(error){toast(error.message,'error')}})
  document.querySelectorAll('[data-action^="read-notification:"]').forEach(n=>n.addEventListener('click',async()=>{try{await repository.update('notifications',n.dataset.action.split(':')[1],{is_read:true});renderRouteContent()}catch(error){toast(error.message,'error')}}))
  document.querySelectorAll('[data-action^="open-notification:"]').forEach(n=>n.addEventListener('click',()=>{const row=rows.find(x=>x.id===n.dataset.action.split(':')[1]);if(row?.link)go(row.link)}))
}

/**
 * Field tuples: [name, label, type, options]
 * The FIRST option of a select is what the database receives when the user
 * leaves it alone, so it must always be a value the column's CHECK constraint
 * accepts. Free-text inputs used to be sent as empty strings, which violated
 * NOT NULL and CHECK constraints on nearly every one of these tables.
 */
const GENERIC_CONFIG={
  documents:{title:'Documents',description:'Company policies, SOPs and shared resources.',
    columns:[['title','Document'],['category','Category'],['storage_path','File'],['visibility','Visibility'],['status','Status']],
    fields:[
      ['title','Document title'],
      ['category','Category','select',['Policy','SOP','Handbook','Form','Template','Compliance','Training Material','Announcement','Other']],
      ['upload','Upload file','file'],
      ['description','Description','textarea'],
      ['external_url','Or paste a link instead (Drive, Notion, website)','url'],
      ['visibility','Who can see it','select',['All Employees','Department Only','Managers Only','HR Only']],
      ['status','Status','select',['Published','Draft','Archived']],
      ['version','Version','text'],
      ['expiry_date','Expiry date','date']
    ]},
  training:{title:'Training',description:'Assigned learning items and completion progress.',
    columns:[['title','Training'],['department','Department'],['due_date','Due date'],['progress','Progress'],['status','Status']],
    fields:[
      ['title','Training title'],
      ['description','Description','textarea'],
      ['upload','Upload material','file'],
      ['department','Department'],
      ['external_url','Or paste a course link','url'],
      ['due_date','Due date','date'],
      ['progress','Progress %','number'],
      ['status','Status','select',['Assigned','In Progress','Completed','Overdue','Cancelled']]
    ]},
  holidays:{title:'Holidays',description:'Manage company and national holidays.',
    columns:[['name','Holiday'],['date','Date'],['type','Type']],
    fields:[
      ['name','Holiday name'],
      ['date','Date','date'],
      ['type','Type','select',['Company Holiday','National Holiday','Regional Holiday','Festival','Optional Holiday']],
      ['is_optional','Optional holiday (employees may choose to work)','checkbox']
    ]},
  shifts:{title:'Shifts',description:'Manage working hours and attendance rules.',
    columns:[['name','Shift'],['start_time','Start'],['end_time','End'],['grace_minutes','Grace minutes'],['min_hours','Minimum hours']],
    fields:[
      ['name','Shift name'],
      ['start_time','Start time','time'],
      ['end_time','End time','time'],
      ['grace_minutes','Grace minutes','number'],
      ['half_day_threshold_minutes','Half-day threshold (minutes)','number'],
      ['min_hours','Minimum hours','number'],
      ['overtime_threshold_minutes','Overtime threshold (minutes)','number'],
      ['is_active','Shift is active','checkbox']
    ]},
  onboarding:{title:'Onboarding',description:'Track new employee onboarding checklists.',
    columns:[['employee','Employee'],['completion','Completion'],['pending','Pending'],['status','Status']],
    fields:[
      ['employee','Employee name'],
      ['completion','Completion %','number'],
      ['pending','Pending items'],
      ['status','Status','select',['In Progress','Completed','Not Started','On Hold']]
    ]},
  offboarding:{title:'Offboarding',description:'Track employee exit checklists.',
    columns:[['employee','Employee'],['last_working_date','Last working date'],['handover_status','Handover'],['status','Status']],
    fields:[
      ['employee','Employee name'],
      ['last_working_date','Last working date','date'],
      ['notice_period','Notice period'],
      ['handover_status','Handover status','select',['Pending','In Progress','Completed']],
      ['assets_returned','All assets returned','checkbox'],
      ['access_revoked','All access revoked','checkbox'],
      ['status','Status','select',['In Progress','Completed','Not Started']]
    ]},
  assets:{title:'Assets',description:'Track assigned devices, accounts and resources.',
    columns:[['asset_id','Asset ID'],['type','Type'],['name','Asset'],['assigned_to','Assigned to'],['condition','Condition'],['status','Status']],
    fields:[
      ['asset_id','Asset ID'],
      ['type','Type','select',['Laptop','Desktop','Monitor','Mobile','Tablet','Headset','Accessory','Software License','SIM / Data Card','Other']],
      ['name','Asset name'],
      ['brand','Brand'],
      ['model','Model'],
      ['serial_number','Serial number'],
      ['condition','Condition','select',['New','Good','Fair','Needs Repair','Damaged']],
      ['status','Status','select',['Available','Assigned','In Repair','Retired','Lost']],
      ['assigned_to','Assigned to'],
      ['issue_date','Issue date','date']
    ]},
  departments:{title:'Departments',description:'Manage company departments.',
    columns:[['name','Department'],['code','Code'],['status','Status']],
    fields:[
      ['name','Department name'],
      ['code','Short code'],
      ['status','Status','select',['Active','Inactive']]
    ]},
  designations:{title:'Designations',description:'Manage job titles and employee ID prefixes.',
    columns:[['title','Designation'],['prefix','Prefix'],['status','Status']],
    fields:[
      ['title','Designation title'],
      ['prefix','Employee ID prefix (e.g. DEV)'],
      ['status','Status','select',['Active','Inactive']]
    ]},
  roles:{title:'Roles',description:'Review workforce access roles.',
    columns:[['name','Role'],['code','Code'],['configurable','Configurable']],
    fields:[
      ['name','Role name'],
      ['code','Code (lowercase, no spaces)'],
      ['description','Description','textarea'],
      ['is_active','Role is active','checkbox']
    ]},
  audit_logs:{title:'Audit Logs',description:'Review important application activity.',
    columns:[['actor','Actor'],['action','Action'],['entity_type','Entity'],['entity_id','Entity ID'],['timestamp','Timestamp'],['ip_address','IP / Source']],readonly:true},
  integrations:{title:'Integrations',description:'Review connected services and deployment tools.',
    columns:[['name','Integration'],['type','Type'],['status','Status'],['last_sync','Last sync']],
    fields:[
      ['name','Name'],
      ['type','Type','select',['Deployment','Database','Storage','Communication','Analytics','Other']],
      ['status','Status','select',['Connected','Disconnected','Error','Pending']]
    ]},
  settings:{title:'System Settings',description:'Manage company-level system configuration.',
    columns:[['group','Group'],['key','Key'],['value','Value']],
    fields:[
      ['group','Group'],
      ['key','Setting key (unique)'],
      ['value','Value'],
      ['description','Description','textarea']
    ]}
}

// Columns the database declares NOT NULL. The form must mark them required,
// otherwise the insert fails with a constraint error the user cannot interpret.
// Modules whose forms can attach a file, and the private bucket it lands in.
const UPLOAD_BUCKETS={documents:'wos-company-documents',training:'wos-company-documents'}

const REQUIRED_FIELDS={
  documents:['title','category'], training:['title'], holidays:['name','date'],
  shifts:['name','start_time','end_time'], assets:['asset_id','type','name'],
  departments:['name','code'], designations:['title','prefix'], roles:['name','code'],
  integrations:['name'], settings:['group','key'], onboarding:['employee'], offboarding:['employee']
}

// Sensible starting values for NOT NULL numeric columns that have DB defaults.
const FIELD_DEFAULTS={
  shifts:{grace_minutes:15,half_day_threshold_minutes:240,min_hours:8,overtime_threshold_minutes:480,is_active:true},
  training:{progress:0},
  onboarding:{completion:0}
}

async function renderGeneric(key){
  const config=GENERIC_CONFIG[key],rows=await list(key)
  const canManage=!config.readonly&&(state.user.role==='super_admin'||isHR()||(['documents','training'].includes(key)&&can('documents.manage')))
  const columns=config.columns.map(([field,label])=>({key:field,label,render:(value,row)=>{
    if(field==='storage_path')return value
      ?`<span class="file-chip" title="${attr(String(value).split('/').pop())}">▤ ${esc(String(value).split('/').pop().replace(/^\d+-/,'').slice(0,26))}</span>`
      :(row.external_url?`<span class="table-secondary">Link only</span>`:`<span class="table-secondary">—</span>`)
    if(/status|priority/.test(field))return badge(value)
    if(/date|timestamp|updated_at/.test(field))return field==='timestamp'?formatDateTime(value):formatDate(value)
    if(field==='completion')return `${progress(value)}<span class="table-secondary">${value}%</span>`
    if(typeof value==='boolean')return badge(value?'Yes':'No')
    return esc(value??'-')
  }}))
  setPage(`${pageHeader(config.title,config.description,canManage?button(`Add ${config.title.replace(/s$/,'')}`,'new-generic'):'')}
    <section class="card"><div class="card-body">${tableHtml(columns,rows,(canManage||UPLOAD_BUCKETS[key])?row=>`${(row.storage_path||row.external_url)?button('Open',`open-file:${row.id}`,'secondary small'):''}${canManage?button('Edit',`edit-generic:${row.id}`,'small'):''}${canManage?button('Delete',`delete-generic:${row.id}`,'danger small'):''}`:null)}</div></section>`)

  document.querySelectorAll('[data-action^="open-file:"]').forEach(node=>node.addEventListener('click',async()=>{
    const row=rows.find(item=>item.id===node.dataset.action.split(':')[1])
    if(!row)return
    if(row.storage_path){
      const label=node.textContent
      node.disabled=true;node.textContent='Opening...'
      try{
        // Buckets are private, so a short-lived signed URL is minted per click.
        const url=await repository.signedUrl(UPLOAD_BUCKETS[key]||'wos-company-documents',row.storage_path,3600)
        window.open(url,'_blank','noopener')
      }catch(error){
        toast(explainStorageError(error),'error','Cannot open file')
      }finally{node.disabled=false;node.textContent=label}
      return
    }
    if(row.external_url)window.open(row.external_url,'_blank','noopener')
  }))
  document.querySelector('[data-action="new-generic"]')?.addEventListener('click',()=>openGenericForm(key,null,config,rows))
  document.querySelectorAll('[data-action^="edit-generic:"]').forEach(n=>n.addEventListener('click',()=>{const row=rows.find(x=>x.id===n.dataset.action.split(':')[1]);if(row)openGenericForm(key,row,config,rows)}))
  document.querySelectorAll('[data-action^="delete-generic:"]').forEach(n=>n.addEventListener('click',async()=>{
    const id=n.dataset.action.split(':')[1]
    const row=rows.find(item=>item.id===id)
    if(!confirm(row?.storage_path?'Delete this record and its uploaded file?':'Delete this record?'))return
    try{
      await repository.remove(key,id)
      if(row?.storage_path&&UPLOAD_BUCKETS[key]){try{await repository.removeFile(UPLOAD_BUCKETS[key],row.storage_path)}catch{/* record already gone */}}
      toast('Record deleted.');renderRouteContent()
    }catch(error){toast(explainDbError(error,config.title),'error')}
  }))
}

function openGenericForm(key,row,config){
  const required=REQUIRED_FIELDS[key]||[]
  const defaults=FIELD_DEFAULTS[key]||{}
  const fields=config.fields.map(([name,label,type='text',options])=>({
    name,label,type,options,
    required:required.includes(name),
    span:['description','textarea'].includes(name)||type==='textarea'?2:undefined,
    default:defaults[name]
  }))
  openForm({
    title:row?`Edit ${config.title.replace(/s$/,'')}`:`Add ${config.title.replace(/s$/,'')}`,
    description:config.description,
    large:fields.length>6,
    fields,
    values:row||{},
    submitLabel:row?'Update record':'Add record',
    onSubmit:async data=>{
      // Blank text inputs used to be sent as empty strings. For a date column
      // that is "invalid input syntax for type date"; for a NOT NULL or CHECK
      // column it is a constraint violation. Dropping them lets the database
      // apply its own defaults instead.
      // A picked file must reach Storage before the row is written, so the row
      // never points at an object that does not exist.
      const bucket=UPLOAD_BUCKETS[key]
      const picked=data.upload instanceof File?data.upload:null
      delete data.upload
      let uploadedPath=null
      if(picked&&bucket){
        const submitButton=document.querySelector('#modal-submit')
        if(submitButton)submitButton.innerHTML='<span class="spinner" style="width:16px;height:16px;border-width:2px"></span> Uploading file...'
        try{
          uploadedPath=await repository.uploadFile(bucket,picked,key)
        }catch(error){
          throw new Error(explainStorageError(error))
        }
      }
      const payload=Object.fromEntries(Object.entries(data).filter(([,value])=>value!==''&&value!==null&&value!==undefined))
      if(uploadedPath)payload.storage_path=uploadedPath
      // company_settings.value is jsonb, so a bare string is not valid JSON.
      if(key==='settings'&&payload.value!==undefined&&typeof payload.value==='string'){
        try{payload.value=JSON.parse(payload.value)}catch{payload.value=String(payload.value)}
      }
      try{
        const saved=row
          ? await repository.update(key,row.id,{...payload,updated_at:nowIso()})
          : await repository.create(key,{...payload,created_at:nowIso(),updated_at:nowIso()})
        if((!saved||(Array.isArray(saved)&&!saved.length))&&uploadedPath&&bucket){
          // The row was rejected, so do not leave the uploaded file orphaned.
          try{await repository.removeFile(bucket,uploadedPath)}catch{/* best effort */}
        }
        // PostgREST answers a blocked write with 200 and an empty array rather
        // than an error, so an empty result means RLS refused it.
        if(!saved||(Array.isArray(saved)&&!saved.length)){
          throw new Error(`The database accepted the request but saved nothing. Your role does not have permission to modify ${config.title}. Ask a Super Admin or HR to grant the matching permission.`)
        }
        toast(row?'Record updated.':'Record added.')
        renderRouteContent()
      }catch(error){
        if(uploadedPath&&bucket){try{await repository.removeFile(bucket,uploadedPath)}catch{/* best effort */}}
        throw new Error(explainDbError(error,config.title))
      }
    }
  })
}

/** Storage errors are terse and unhelpful by default. */
function explainStorageError(error){
  const message=String(error?.message||'Upload failed')
  if(/exceeded the maximum allowed size|payload too large|413/i.test(message))
    return 'That file is larger than the 20 MB limit for this bucket.'
  if(/mime type|not supported/i.test(message))
    return `This bucket does not accept that file type. ${message}`
  if(/row-level security|not authorized|403|Unauthorized/i.test(message))
    return 'You do not have permission to upload company documents. Ask a Super Admin to grant the "documents.manage" permission.'
  if(/Bucket not found|404/i.test(message))
    return 'The storage bucket "wos-company-documents" does not exist in this Supabase project. Run supabase/setup/01_FULL_DATABASE_SETUP.sql, or create the bucket manually under Storage.'
  return message
}

/** Turns raw Postgres/PostgREST errors into something an HR user can act on. */
function explainDbError(error,label='record'){
  const message=String(error?.message||'Unknown error')
  const details=String(error?.details?.details||error?.details?.hint||'')
  if(/violates row-level security|permission denied/i.test(message))
    return `You do not have permission to change ${label}. Ask a Super Admin to grant the matching role permission.`
  if(/violates check constraint/i.test(message))
    return `One of the values is not allowed for this field. Pick an option from the dropdown instead of typing a custom value. (${message})`
  if(/null value in column "([^"]+)"/i.test(message)){
    const column=message.match(/null value in column "([^"]+)"/i)[1]
    return `"${human(column)}" is required and cannot be left blank.`
  }
  if(/duplicate key|already exists|unique constraint/i.test(message))
    return `A ${label.replace(/s$/,'').toLowerCase()} with that name or code already exists. Use a different one.`
  if(/invalid input syntax for type (date|timestamp)/i.test(message))
    return 'A date field has an invalid value. Use the date picker or clear the field.'
  if(/invalid input syntax for type (integer|numeric)/i.test(message))
    return 'A number field contains text. Enter digits only.'
  if(/foreign key/i.test(message))
    return `That reference does not exist. Pick an existing record instead. (${message})`
  return details?`${message} — ${details}`:message
}


/**
 * Loads a person's project record. Pass null for yourself.
 * Falls back to reading the projects table directly when the SQL has not been
 * applied — RLS still limits what comes back, so the fallback is safe.
 */
async function loadWorkHistory(employeeId = null) {
  try {
    const [history, summaryRows] = await Promise.all([
      repository.rpc('employee_work_history', { p_employee_id: employeeId }),
      repository.rpc('employee_experience_summary', { p_employee_id: employeeId })
    ])
    const summary = Array.isArray(summaryRows) ? summaryRows[0] : summaryRows
    return { history: Array.isArray(history) ? history : [], summary, ready: true }
  } catch (error) {
    const text = String(error?.message || '') + String(error?.details?.code || '')
    if (!/PGRST202|PGRST203|does not exist|Not Found|404/i.test(text)) throw error
    const target = employeeId || state.user.id
    const rows = (await list('projects')).filter(row => row.assigned_employee_id === target)
    const worked = row => {
      if (row.employee_started_at && row.employee_completed_at)
        return Math.max(0, Math.round((new Date(row.employee_completed_at) - new Date(row.employee_started_at)) / 86400000))
      if (row.employee_started_at)
        return Math.max(0, Math.round((Date.now() - new Date(row.employee_started_at)) / 86400000))
      return null
    }
    return {
      ready: false,
      history: rows.map(row => ({
        project_id: row.id, project_code: row.project_code, project_name: row.project_name,
        client_name: row.client_name, department_name: row.department_name, description: row.description,
        scope: row.scope, status: row.status, priority: row.priority,
        assigned_by_name: row.project_manager_name, assigned_on: row.created_at,
        planned_start: row.start_date, target_delivery: row.target_delivery_date,
        started_on: row.employee_started_at, submitted_on: row.employee_completed_at,
        manager_closed_on: row.actual_completion_date, days_worked: worked(row),
        was_delivered_on_time: row.employee_completed_at && row.target_delivery_date
          ? new Date(row.employee_completed_at) <= new Date(row.target_delivery_date) : null,
        employee_note: row.employee_note
      })),
      summary: null
    }
  }
}

function workHistoryTableHtml(history) {
  if (!history.length) return empty('No projects recorded yet.')
  return `<div class="table-wrap"><table><thead><tr>
      <th>Project</th><th>Client</th><th>Started</th><th>Submitted</th><th>Days</th><th>On time</th><th>Status</th>
    </tr></thead><tbody>
    ${history.map(row => `<tr>
      <td><strong>${esc(row.project_name)}</strong><br/><span class="table-secondary">${esc(row.project_code || '')}</span></td>
      <td>${esc(row.client_name || '-')}</td>
      <td>${row.started_on ? esc(formatDate(row.started_on)) : '<span class="table-secondary">Not started</span>'}</td>
      <td>${row.submitted_on ? esc(formatDate(row.submitted_on)) : '<span class="table-secondary">In progress</span>'}</td>
      <td>${row.days_worked != null ? row.days_worked : '-'}</td>
      <td>${row.was_delivered_on_time === true ? '<span class="badge success">Yes</span>'
           : row.was_delivered_on_time === false ? '<span class="badge warning">Late</span>'
           : '<span class="table-secondary">—</span>'}</td>
      <td>${badge(row.status)}</td>
    </tr>`).join('')}
  </tbody></table></div>`
}

function experienceStatsHtml(summary, history) {
  const total = summary?.total_projects ?? history.length
  const delivered = summary?.delivered_projects ?? history.filter(r => r.submitted_on).length
  const days = summary?.total_days_worked ?? history.reduce((sum, r) => sum + (r.days_worked || 0), 0)
  const clients = summary?.distinct_clients ?? new Set(history.map(r => r.client_name).filter(Boolean)).size
  return `<div class="grid grid-4">
    ${stat('Projects', total, '▣', 'Assigned to this employee')}
    ${stat('Delivered', delivered, '✓', 'Submitted or completed')}
    ${stat('Days worked', days, '◷', 'Across all projects')}
    ${stat('Clients', clients, '◈', 'Distinct clients served')}
  </div>`
}

/**
 * Print-ready experience certificate.
 * Everything on it comes from the database — no figure is typed by hand, so it
 * cannot drift from the actual record.
 */
function openExperienceCertificate(summary, history, employee) {
  const name = summary?.full_name || employee?.full_name || 'Employee'
  const code = summary?.employee_code || employee?.employee_id || ''
  const designation = summary?.designation_title || employee?.designation_name || 'Employee'
  const department = summary?.department_name || employee?.department_name || ''
  const joined = summary?.joining_date || employee?.joining_date
  const last = summary?.last_working_date
  const tenure = summary?.tenure_text || ''
  const delivered = summary?.delivered_projects ?? history.filter(r => r.submitted_on).length
  const total = summary?.total_projects ?? history.length
  const days = summary?.total_days_worked ?? history.reduce((sum, r) => sum + (r.days_worked || 0), 0)
  const clients = summary?.client_list || [...new Set(history.map(r => r.client_name).filter(Boolean))].join(', ')
  const skills = Array.isArray(summary?.skills) ? summary.skills : (Array.isArray(employee?.skills) ? employee.skills : [])

  openModal({
    title: 'Experience record',
    description: 'Generated from this employee\'s project history. Use Print to save as PDF.',
    large: true,
    body: `<div id="certificate-sheet" class="certificate">
      <div class="cert-head">
        <div>
          <h1>IT CYBER</h1>
          <span>Workforce OS — Employee Experience Record</span>
        </div>
        <div class="cert-date">Generated ${esc(formatDate(today()))}</div>
      </div>

      <h2 class="cert-name">${esc(name)}</h2>
      <p class="cert-sub">${esc(code)}${code ? ' · ' : ''}${esc(designation)}${department ? ` · ${esc(department)}` : ''}</p>

      <table class="cert-facts">
        <tr><td>Date of joining</td><td>${esc(joined ? formatDate(joined) : 'Not recorded')}</td></tr>
        <tr><td>${last ? 'Last working date' : 'Status'}</td><td>${esc(last ? formatDate(last) : (summary?.account_status || 'Active'))}</td></tr>
        <tr><td>Total service</td><td>${esc(tenure || 'Not calculated')}</td></tr>
        <tr><td>Employment type</td><td>${esc(summary?.employment_type || employee?.employment_type || 'Not recorded')}</td></tr>
        <tr><td>Work location</td><td>${esc(summary?.work_location || employee?.work_location || 'Not recorded')}</td></tr>
      </table>

      <p class="cert-para">
        This is to record that <strong>${esc(name)}</strong> served IT CYBER as
        <strong>${esc(designation)}</strong>${department ? ` in the ${esc(department)} department` : ''}${joined ? `, from <strong>${esc(formatDate(joined))}</strong>` : ''}${last ? ` to <strong>${esc(formatDate(last))}</strong>` : ' to date'}${tenure ? `, a period of <strong>${esc(tenure)}</strong>` : ''}.
        During this time ${esc(name.split(' ')[0])} was assigned <strong>${total}</strong> project${total === 1 ? '' : 's'}${clients ? ` for ${esc(String(clients).split(',').length)} client${String(clients).split(',').length === 1 ? '' : 's'}` : ''},
        of which <strong>${delivered}</strong> ${delivered === 1 ? 'was' : 'were'} delivered, accounting for approximately <strong>${days}</strong> working days of project engagement.
      </p>

      ${clients ? `<div class="cert-block"><h3>Clients served</h3><p>${esc(clients)}</p></div>` : ''}
      ${skills.length ? `<div class="cert-block"><h3>Skills on record</h3><p>${esc(skills.join(', '))}</p></div>` : ''}

      <div class="cert-block">
        <h3>Project record</h3>
        ${history.length ? `<table class="cert-table"><thead><tr>
            <th>Project</th><th>Client</th><th>Period</th><th>Days</th><th>Status</th>
          </tr></thead><tbody>
          ${history.map(row => `<tr>
            <td>${esc(row.project_name)}</td>
            <td>${esc(row.client_name || '-')}</td>
            <td>${row.started_on ? esc(formatDate(row.started_on)) : '-'} — ${row.submitted_on ? esc(formatDate(row.submitted_on)) : 'ongoing'}</td>
            <td>${row.days_worked != null ? row.days_worked : '-'}</td>
            <td>${esc(row.status)}</td>
          </tr>`).join('')}
        </tbody></table>` : '<p>No projects recorded.</p>'}
      </div>

      <div class="cert-foot">
        <div><span class="cert-line"></span>Authorised signatory</div>
        <div class="cert-note">This record is generated from ITCYBER Workforce OS and reflects data held on ${esc(formatDate(today()))}. It is a record of assignment, not a substitute for a signed experience certificate on company letterhead.</div>
      </div>
    </div>`,
    footer: `<button class="button secondary" data-close-modal>Close</button><button class="button secondary" id="cert-copy">Copy summary</button><button class="button" id="cert-print">Print / Save PDF</button>`,
    onReady(root) {
      root.querySelectorAll('[data-close-modal]').forEach(b => b.addEventListener('click', closeModal))
      root.querySelector('#cert-print')?.addEventListener('click', () => {
        const sheet = root.querySelector('#certificate-sheet')
        const win = window.open('', '_blank')
        if (!win) { toast('Allow pop-ups to print this record.', 'error'); return }
        win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Experience record — ${esc(name)}</title>
          <style>
            body{font-family:Georgia,'Times New Roman',serif;color:#111;margin:40px;line-height:1.65}
            h1{font-size:22px;letter-spacing:3px;margin:0}
            h2{font-size:20px;margin:22px 0 2px}
            h3{font-size:13px;text-transform:uppercase;letter-spacing:1px;color:#555;margin:22px 0 6px;border-bottom:1px solid #ddd;padding-bottom:4px}
            table{width:100%;border-collapse:collapse;margin-top:6px;font-size:12px}
            th,td{border:1px solid #ccc;padding:6px 9px;text-align:left}
            th{background:#f3f3f3}
            .cert-facts td:first-child{width:180px;font-weight:bold;background:#fafafa}
            .cert-head{display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:10px}
            .cert-sub{color:#555;margin:0 0 18px}
            .cert-para{text-align:justify;margin:18px 0}
            .cert-line{display:block;width:210px;border-top:1px solid #111;margin-bottom:5px}
            .cert-foot{margin-top:48px;font-size:11px}
            .cert-note{color:#666;margin-top:24px;font-size:10px;line-height:1.5}
            .cert-date{font-size:11px;color:#555}
          </style></head><body>${sheet.innerHTML}</body></html>`)
        win.document.close()
        setTimeout(() => win.print(), 350)
      })
      root.querySelector('#cert-copy')?.addEventListener('click', async () => {
        const text = [
          `${name} (${code})`, `${designation}${department ? ` · ${department}` : ''}`,
          joined ? `Joined: ${formatDate(joined)}` : '', last ? `Last working day: ${formatDate(last)}` : '',
          tenure ? `Total service: ${tenure}` : '',
          `Projects assigned: ${total}, delivered: ${delivered}`,
          `Approximate project days: ${days}`, clients ? `Clients: ${clients}` : '',
          '', 'Project record:',
          ...history.map(row => `  - ${row.project_name} (${row.client_name || 'internal'}) ${row.started_on ? formatDate(row.started_on) : '?'} to ${row.submitted_on ? formatDate(row.submitted_on) : 'ongoing'} — ${row.status}`)
        ].filter(Boolean).join('\n')
        try { await navigator.clipboard.writeText(text); toast('Summary copied.', 'success') }
        catch { toast('Could not copy. Use Print instead.', 'error') }
      })
    }
  })
}

async function renderProfile(){
  const user=state.user
  const detail=(label,value)=>`<div class="detail-block"><label>${esc(label)}</label><div>${esc(value||'-')}</div></div>`
  setPage(`${pageHeader('My Profile','Personal, employment and contact information.',button('Edit profile','edit-profile'))}
    <section class="card profile-hero">${avatarHtml(user,'profile-large')}<div class="profile-details"><h2>${esc(user.full_name)}</h2><p>${esc(user.employee_id)} · ${esc(user.designation_name)} · ${esc(user.department_name)}</p></div>${badge(user.status)}</section>
    <div class="grid grid-2" style="margin-top:18px">
      ${card('Contact details',`<div class="detail-grid">
        ${detail('Company email',user.company_email)}
        ${detail('Personal email',user.personal_email)}
        ${detail('Mobile',user.mobile_number)}
        ${detail('Alternate mobile',user.alternative_mobile_number)}
        ${detail('Current address',user.current_address)}
        ${detail('Permanent address',user.permanent_address)}
        ${detail('Emergency contact',user.emergency_contact_name)}
        ${detail('Emergency number',user.emergency_contact_number)}
      </div>`)}
      ${card('Employment details',`<div class="detail-grid">
        <div class="detail-block"><label>Role</label><div>${badge(user.role)}</div></div>
        ${detail('Joining date',formatDate(user.joining_date))}
        ${detail('Work mode',user.work_mode)}
        ${detail('Work location',user.work_location)}
        ${detail('Shift',user.shift_name)}
        ${detail('Skills',Array.isArray(user.skills)?user.skills.join(', '):user.skills)}
      </div><p class="form-help" style="margin-top:14px">Role, department, designation, shift and joining date are managed by HR. Contact them if any of these are wrong.</p>`)}
    </div>
    <section class="card" id="work-history-card" style="margin-top:18px"><div class="card-head"><h2>Work history</h2><span class="table-secondary">Every project assigned to you</span></div><div class="card-body" id="work-history-body">${loadingCard('Loading your project record...')}</div></section>`)

  renderProfileWorkHistory()

  document.querySelector('[data-action="edit-profile"]')?.addEventListener('click',()=>openForm({
    title:'Edit profile',
    description:'Update your own contact details. Employment fields are managed by HR.',
    large:true,
    fields:[
      {name:'full_name',label:'Full name',required:true},
      {name:'personal_email',label:'Personal email',type:'email'},
      {name:'mobile_number',label:'Mobile number'},
      {name:'alternative_mobile_number',label:'Alternate mobile number'},
      {name:'current_address',label:'Current address',span:2},
      {name:'permanent_address',label:'Permanent address',span:2},
      {name:'emergency_contact_name',label:'Emergency contact name'},
      {name:'emergency_contact_number',label:'Emergency contact number'},
      {name:'work_location',label:'Work location'},
      {name:'profile_photo_url',label:'Profile photo URL'},
      {name:'skills',label:'Skills',span:2,placeholder:'Comma-separated, e.g. React, Node.js, SQL'}
    ],
    values:{...user,skills:Array.isArray(user.skills)?user.skills.join(', '):user.skills||''},
    submitLabel:'Save profile',
    onSubmit:async data=>{
      const skills=String(data.skills||'').split(',').map(item=>item.trim()).filter(Boolean)
      const updated=await saveMyProfile({...data,skills})
      state.user={...state.user,...updated}
      toast('Profile updated.')
      renderShell()
      renderRouteContent()
    }
  }))
}

async function renderProfileWorkHistory() {
  const host = document.querySelector('#work-history-body')
  if (!host) return
  try {
    const { history, summary, ready } = await loadWorkHistory(null)
    host.innerHTML = `
      ${experienceStatsHtml(summary, history)}
      <div style="margin-top:18px">${workHistoryTableHtml(history)}</div>
      ${summary?.tenure_text ? `<p class="form-help" style="margin-top:14px">With IT CYBER for <strong>${esc(summary.tenure_text)}</strong>${summary.client_list ? ` · Clients served: ${esc(summary.client_list)}` : ''}</p>` : ''}
      ${!ready ? `<div class="info-box" style="margin-top:14px">Run <code>supabase/setup/14_WORK_HISTORY.sql</code> to enable tenure and client totals.</div>` : ''}
      <div class="row-actions" style="margin-top:16px">${history.length ? button('View experience record','my-experience','secondary small') : ''}</div>`
    document.querySelector('[data-action="my-experience"]')?.addEventListener('click',
      () => openExperienceCertificate(summary, history, state.user))
  } catch (error) {
    host.innerHTML = `<div class="error-box">${esc(error.message || 'Could not load your work history')}</div>`
  }
}

/**
 * Saves the signed-in employee's own profile.
 *
 * A plain PATCH on workforce.employees does not work for a normal employee:
 * the employees_update RLS policy only admits HR/admin, so the request matches
 * zero rows and PostgREST answers 200 with []. That looked like success while
 * saving nothing. This routes through the update_my_profile RPC instead, and
 * refuses to report success unless a row actually comes back.
 */
async function saveMyProfile(data){
  const payload={
    p_full_name:data.full_name ?? null,
    p_personal_email:data.personal_email ?? null,
    p_mobile_number:data.mobile_number ?? null,
    p_alternative_mobile_number:data.alternative_mobile_number ?? null,
    p_current_address:data.current_address ?? null,
    p_permanent_address:data.permanent_address ?? null,
    p_emergency_contact_name:data.emergency_contact_name ?? null,
    p_emergency_contact_number:data.emergency_contact_number ?? null,
    p_profile_photo_url:data.profile_photo_url ?? null,
    p_work_location:data.work_location ?? null,
    p_skills:Array.isArray(data.skills)?data.skills:null
  }
  try{
    const result=await repository.rpc('update_my_profile',payload)
    const row=Array.isArray(result)?result[0]:result
    if(row&&row.id)return row
    throw new Error('The profile service returned no data.')
  }catch(error){
    const text=String(error?.message||'')+String(error?.details?.code||'')
    const rpcMissing=/PGRST202|PGRST203|does not exist|Not Found|404/i.test(text)
    if(!rpcMissing)throw new Error(explainDbError(error,'your profile'))

    // The SQL has not been applied yet. HR and admins can still write directly,
    // so try that — but verify a row actually changed instead of assuming it did.
    const direct=await repository.update('employees',state.user.id,{
      full_name:data.full_name,personal_email:data.personal_email,mobile_number:data.mobile_number,
      alternative_mobile_number:data.alternative_mobile_number,current_address:data.current_address,
      permanent_address:data.permanent_address,emergency_contact_name:data.emergency_contact_name,
      emergency_contact_number:data.emergency_contact_number,profile_photo_url:data.profile_photo_url,
      work_location:data.work_location,skills:data.skills,updated_at:nowIso()
    })
    const row=Array.isArray(direct)?direct[0]:direct
    if(row&&row.id)return row
    throw new Error('Profile could not be saved. Run supabase/setup/08_PROFILE_SELF_SERVICE.sql in the Supabase SQL editor — without it, only HR and admins can edit employee records, so your changes are silently discarded.')
  }
}


/**
 * System Check.
 *
 * Answers, in one screen, the questions that are otherwise guesswork:
 *   - which build is actually being served (browser and CDN caches lie)
 *   - which SQL files have been applied to this Supabase project
 *   - whether THIS user can really write their own profile
 * Every check runs live against the database. Nothing here is hard-coded.
 */
async function renderDiagnostics(){
  setPage(`${pageHeader('System Check','Verifying the live build and the database features it depends on.')}${loadingCard('Running checks...')}`)

  const checks=[]
  const add=(name,status,detail,fix='')=>checks.push({name,status,detail,fix})

  // --- 1. Which build is live -----------------------------------------------
  const expected='2026.08.08-FINAL'
  const version=CONFIG.BUILD_VERSION||'unknown'
  add('Live build version',
    version===expected?'pass':'fail',
    version===expected?`${version} — this is the current build.`:`This deployment is serving build "${version}", not "${expected}".`,
    version===expected?'':'The browser or Vercel is still serving an old file. Hard-refresh with Ctrl+Shift+R, or open the site in a private window. If it still shows the old version, the new index.html was not deployed.')

  // --- 2. Session -----------------------------------------------------------
  add('Signed in as','pass',
    `${state.user.full_name} · ${state.user.employee_id||'no employee ID'} · role "${state.user.role}"`,
    '')

  const permissions=state.user.permissions||[]
  add('Permissions granted to this role',
    permissions.length?'pass':'warn',
    permissions.includes('*')?'Super admin — all permissions.':(permissions.join(', ')||'None. This account can only use self-service pages.'),
    '')

  // --- 3. Database feature probes -------------------------------------------
  const probe=async(label,fn,fixText)=>{
    try{
      const value=await fn()
      add(label,'pass',value,'')
    }catch(error){
      const text=String(error?.message||'')+String(error?.details?.code||'')
      const missing=/PGRST202|PGRST203|does not exist|Not Found|404/i.test(text)
      add(label,'fail',missing?'Function not found in the database.':String(error.message||error),fixText)
    }
  }

  await probe('SQL 08 — profile self-service',async()=>{
    // All-null arguments change nothing. It only proves the function runs and
    // that this user is allowed to call it.
    const result=await repository.rpc('update_my_profile',{})
    const row=Array.isArray(result)?result[0]:result
    if(!row||!row.id)throw new Error('The function ran but returned no row.')
    return `Installed and callable. Your profile row was reachable (${esc(row.full_name)}).`
  },'Run supabase/setup/08_PROFILE_SELF_SERVICE.sql in the Supabase SQL editor. Until then "Edit profile" cannot save for anyone below HR.')

  await probe('SQL 06 — messaging contacts',async()=>{
    const rows=await repository.rpc('list_message_contacts',{})
    return `Installed. ${Array.isArray(rows)?rows.length:0} colleague(s) available to message.`
  },'Run supabase/setup/06_SECURE_MESSAGING.sql.')

  await probe('SQL 06 — message threads',async()=>{
    const rows=await repository.rpc('my_message_threads',{})
    return `Installed. ${Array.isArray(rows)?rows.length:0} conversation(s) visible to you.`
  },'Run supabase/setup/06_SECURE_MESSAGING.sql.')

  await probe('SQL 14 — work history & experience',async()=>{
    const rows=await repository.rpc('employee_experience_summary',{p_employee_id:null})
    const row=Array.isArray(rows)?rows[0]:rows
    return row?`Installed. ${row.total_projects||0} project(s), ${row.total_days_worked||0} day(s) on your record.`:'Installed.'
  },'Run supabase/setup/14_WORK_HISTORY.sql to enable tenure, client totals and the experience record.')

  await probe('SQL 13 — my projects',async()=>{
    const rows=await repository.rpc('my_projects',{})
    return `Installed. ${Array.isArray(rows)?rows.length:0} project(s) assigned to you.`
  },'Run supabase/setup/13_MY_PROJECTS.sql to enable the My Projects page tracking.')

  await probe('SQL 11 — admin-only attendance',async()=>{
    const rows=await repository.rpc('attendance_roster',{})
    return `Installed. ${Array.isArray(rows)?rows.length:0} employee(s) on today's roster.`
  },'Run supabase/setup/11_ADMIN_ONLY_ATTENDANCE.sql. Until then employees can still clock themselves in.')

  add('Can you record attendance?',canManageAttendance()?'pass':'warn',
    canManageAttendance()?'Yes — you can clock employees in and out from Attendance Management.':'No. Only Super Admin, HR Admin, or a role holding "attendance.manage" can record attendance.',
    canManageAttendance()?'':'This is intentional. Employees no longer clock themselves in.')

  // --- 4. Storage bucket ----------------------------------------------------
  try{
    const response=await fetch(`${CONFIG.SUPABASE_URL.replace(/\/$/,'')}/storage/v1/object/list/wos-company-documents`,{
      method:'POST',
      headers:{apikey:CONFIG.SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${repository.session?.access_token||CONFIG.SUPABASE_PUBLISHABLE_KEY}`,'Content-Type':'application/json'},
      body:JSON.stringify({prefix:'',limit:1})
    })
    if(response.ok){
      const items=await response.json()
      add('Storage bucket for uploads','pass',`"wos-company-documents" is reachable (${Array.isArray(items)?items.length:0} object(s) sampled).`,'')
    }else if(response.status===404){
      add('Storage bucket for uploads','fail','Bucket "wos-company-documents" does not exist.','Supabase → Storage → New bucket → name it wos-company-documents, keep it private. Or re-run 01_FULL_DATABASE_SETUP.sql.')
    }else{
      add('Storage bucket for uploads','warn',`Bucket responded with HTTP ${response.status}. Uploads may still work for authorised roles.`,'')
    }
  }catch(error){
    add('Storage bucket for uploads','fail',String(error.message||error),'Check Supabase → Settings → API and your network connection.')
  }

  // --- 5. Can this user actually write documents? ---------------------------
  try{
    const rows=await list('documents')
    add('Documents table readable','pass',`${rows.length} document(s) visible to you.`,'')
  }catch(error){
    add('Documents table readable','fail',String(error.message||error),'Check that the workforce schema is listed under Supabase → Settings → API → Exposed schemas.')
  }

  const canManageDocuments=state.user.role==='super_admin'||isHR()||can('documents.manage')
  add('Can you add documents?',canManageDocuments?'pass':'warn',
    canManageDocuments?'Yes — your role has document management rights.':'No. Your role lacks "documents.manage", so the database will reject new documents.',
    canManageDocuments?'':'Ask a Super Admin to grant documents.manage under Administration → Permissions.')

  // --- Render ---------------------------------------------------------------
  const icon=status=>status==='pass'?'✅':status==='warn'?'⚠️':'❌';
  const failed=checks.filter(item=>item.status==='fail').length

  setPage(`${pageHeader('System Check','Verifying the live build and the database features it depends on.',button('Run again','diag-rerun','secondary'))}
    <section class="card card-pad" style="margin-bottom:16px">
      <div class="info-box" style="${failed?'border-color:var(--danger);background:var(--danger-soft)':''}">
        <strong>${failed?`${failed} check${failed>1?'s':''} failed.`:'All checks passed.'}</strong>
        ${failed?' Fix the red items below, top to bottom. Later checks often fail only because an earlier one did.':' The app and database are correctly set up.'}
      </div>
    </section>
    <section class="card"><div class="card-body"><div class="list">
      ${checks.map(item=>`<div class="list-item"><div class="list-item-main">
        <h3>${icon(item.status)} ${esc(item.name)}</h3>
        <p>${esc(item.detail)}</p>
        ${item.fix?`<p style="margin-top:8px;padding:9px 12px;border-radius:8px;background:var(--warning-soft);border:1px solid var(--border);font-size:12.5px"><strong>Fix:</strong> ${esc(item.fix)}</p>`:''}
      </div></div>`).join('')}
    </div></div></section>
    <section class="card card-pad" style="margin-top:16px">
      <h2 style="margin:0 0 10px;font-size:15px">Environment</h2>
      <div class="detail-grid">
        <div class="detail-block"><label>Build</label><div>${esc(CONFIG.BUILD_VERSION||'unknown')}</div></div>
        <div class="detail-block"><label>Supabase project</label><div style="word-break:break-all;font-size:12px">${esc(CONFIG.SUPABASE_URL||'-')}</div></div>
        <div class="detail-block"><label>Schema</label><div>${esc(CONFIG.SUPABASE_SCHEMA||'-')}</div></div>
        <div class="detail-block"><label>Mode</label><div>${CONFIG.DEMO_MODE?'Demo (local data)':'Live Supabase'}</div></div>
      </div>
    </section>`)
  document.querySelector('[data-action="diag-rerun"]')?.addEventListener('click',renderDiagnostics)
}

function renderPreferences(){
  const dark=document.documentElement.classList.contains('dark')
  const remember=localStorage.getItem(STORAGE_REMEMBER)!=='false'
  setPage(`${pageHeader('Preferences','Theme, display and session preferences.')}
    <div class="grid grid-2">
      ${card('Appearance',`<div class="list"><div class="list-item"><div><h3>Theme</h3><p>Use a light or dark interface.</p></div><button class="button secondary" data-action="toggle-theme-page">${dark?'Switch to light':'Switch to dark'}</button></div><div class="list-item"><div><h3>Sidebar</h3><p>Collapse the desktop navigation to create more space.</p></div><button class="button secondary" data-action="collapse-sidebar-page">${state.sidebarCollapsed?'Expand':'Collapse'}</button></div></div>`)}
      ${card('Session',`<div class="list"><div class="list-item"><div><h3>Remember session</h3><p>Current setting: ${remember?'enabled':'disabled'}.</p></div>${badge(remember?'Enabled':'Disabled')}</div><div class="list-item"><div><h3>Automatic timeout</h3><p>Inactive sessions sign out after ${CONFIG.SESSION_TIMEOUT_MINUTES} minutes.</p></div>${badge('Protected')}</div></div>`)}
      ${CONFIG.DEMO_MODE?card('Demo data',`<p style="color:var(--muted);font-size:12px;line-height:1.6">Reset all local demo records to their original values.</p>${button('Reset demo database','reset-demo','danger')}`):''}
    </div>`)
  document.querySelector('[data-action="open-diagnostics"]')?.addEventListener('click',()=>go('/diagnostics'))
  document.querySelector('[data-action="toggle-theme-page"]')?.addEventListener('click',toggleTheme)
  document.querySelector('[data-action="collapse-sidebar-page"]')?.addEventListener('click',()=>{state.sidebarCollapsed=!state.sidebarCollapsed;localStorage.setItem('itcyber-sidebar-collapsed',String(state.sidebarCollapsed));renderShell();renderRouteContent()})
  document.querySelector('[data-action="reset-demo"]')?.addEventListener('click',()=>{if(confirm('Reset all demo records?')){repository.reset();toast('Demo database reset.');renderRouteContent()}})
}

async function renderPermissions(){
  const [roles,permissions,grants]=await Promise.all([list('roles'),list('permissions'),list('role_permissions')])
  setPage(`${pageHeader('Role Permissions','Manage module access by role.')}
    <div class="grid grid-auto">${roles.map(role=>`<section class="card card-pad"><div style="display:flex;align-items:start;justify-content:space-between;gap:12px"><div><h2 style="margin:0;font-size:18px">${esc(role.name)}</h2><span class="table-secondary">${esc(role.code)}</span></div>${badge(role.configurable===false?'System role':'Configurable')}</div><div class="list" style="margin-top:16px">${permissions.map(permission=>{const granted=role.code==='super_admin'||grants.some(g=>g.role_id===role.id&&g.permission_id===permission.id);return `<label class="list-item" style="align-items:center"><div><h3>${esc(permission.permission)}</h3><p>${esc(permission.description||permission.module||'')}</p></div><input type="checkbox" data-permission-toggle="${role.id}:${permission.id}" ${granted?'checked':''} ${role.code==='super_admin'?'disabled':''} style="width:18px;height:18px;accent-color:var(--primary)" /></label>`}).join('')}</div></section>`).join('')}</div>`)
  document.querySelectorAll('[data-permission-toggle]').forEach(input=>input.addEventListener('change',async()=>{
    const [roleId,permissionId]=input.dataset.permissionToggle.split(':')
    const existing=grants.find(g=>g.role_id===roleId&&g.permission_id===permissionId)
    try{
      if(input.checked&&!existing)await repository.create('role_permissions',{role_id:roleId,permission_id:permissionId})
      if(!input.checked&&existing)await repository.remove('role_permissions',existing.id)
      toast('Permission updated.');renderRouteContent()
    }catch(error){input.checked=!input.checked;toast(error.message,'error','Permission update failed')}
  }))
}

function renderHelp(){
  setPage(`${pageHeader('Help & Support','Common guidance for using Workforce OS.',button('Run System Check','open-diagnostics'))}
    <section class="card card-pad" style="margin-bottom:16px"><div class="info-box"><strong>Something not saving?</strong> Open <strong>System Check</strong>. It reports which build is live and which database scripts have been applied, so you can see the cause instead of guessing.</div></section>
    <div class="grid grid-2">
      ${card('Login help',`<div class="list"><div class="list-item"><div><h3>Email login</h3><p>Use your company email and Supabase Auth password.</p></div></div><div class="list-item"><div><h3>Employee ID login</h3><p>This uses the ${esc(CONFIG.EDGE_LOGIN_FUNCTION)} Edge Function. The app now shows the actual function error instead of a generic non-2xx alert.</p></div></div><div class="list-item"><div><h3>Profile not linked</h3><p>Existing legacy accounts may need one-time linking, but new employees created from Employees → Add employee are linked automatically by the secure admin Edge Function.</p></div></div></div>`)}
      ${card('Daily workflow',`<div class="list"><div class="list-item"><div><h3>1. Clock in</h3><p>Open Attendance at the start of the workday.</p></div></div><div class="list-item"><div><h3>2. Update tasks</h3><p>Keep progress, actual hours and status accurate.</p></div></div><div class="list-item"><div><h3>3. Submit report</h3><p>Record completed work, blockers and tomorrow’s plan.</p></div></div><div class="list-item"><div><h3>4. Clock out</h3><p>Finish attendance after submitting the daily report.</p></div></div></div>`)}
      ${card('Build & deployment',`<div class="detail-grid" style="margin-bottom:14px"><div class="detail-block"><label>Build version</label><div><strong>${esc(CONFIG.BUILD_VERSION||'unknown')}</strong></div></div><div class="detail-block"><label>Data source</label><div>${CONFIG.DEMO_MODE?'Demo (local)':'Supabase (live)'}</div></div></div><div class="info-box">This version is static. Upload the complete folder to Vercel, Netlify or any static host. No npm install and no React build are required.</div><p style="color:var(--muted);font-size:12px;line-height:1.6;margin-top:15px">Edit <strong>assets/js/config.js</strong> when changing Supabase URL, publishable key, schema or Edge Function name.</p>`)}
      ${card('Security',`<div class="warning-box">Never place a Supabase service-role key in browser code. Only the public publishable key belongs in config.js.</div><p style="color:var(--muted);font-size:12px;line-height:1.6;margin-top:15px">Database access must be protected with Row Level Security policies. Authentication alone does not replace RLS.</p>`)}
    </div>`)
}

function renderUnauthorized(){
  setPage(`${pageHeader('Access denied','Your role does not have permission to open this module.')}<section class="card card-pad"><div class="warning-box">Contact your administrator if you believe this access should be enabled.</div><div style="margin-top:16px">${button('Back to dashboard','unauthorized-home')}</div></section>`)
  document.querySelector('[data-action="unauthorized-home"]')?.addEventListener('click',()=>go('/dashboard'))
}

function exportCsv(filename,rows){
  if(!rows.length){toast('There is no data to export.','info');return}
  const keys=[...new Set(rows.flatMap(row=>Object.keys(row)))].filter(key=>!['permissions','checklist','department_data'].includes(key))
  const quote=value=>`"${String(Array.isArray(value)?value.join(', '):value??'').replaceAll('"','""')}"`
  const csv=[keys.map(quote).join(','),...rows.map(row=>keys.map(key=>quote(typeof row[key]==='object'&&row[key]!==null?JSON.stringify(row[key]):row[key])).join(','))].join('\n')
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename;link.click();URL.revokeObjectURL(url)
}

function routeAllowed(path){
  const superOnly=['/admin/departments','/admin/designations','/admin/roles','/admin/permissions','/admin/audit-logs','/admin/integrations','/admin/settings']
  if(superOnly.includes(path))return state.user.role==='super_admin'
  if(['/employees','/attendance-management','/attendance-corrections','/leave-management','/holidays','/shifts','/onboarding','/offboarding','/assets'].includes(path))return isHR()||can(path.includes('employees')?'employees.manage':path.includes('leave')||path.includes('holiday')?'leave.manage':'attendance.manage')
  if(['/team','/team-attendance','/team-workload','/report-review','/leave-approvals'].includes(path))return isManager()||can('team.view')||can('tasks.assign')||can('reports.review')||can('leave.manage')
  return true
}

async function renderRouteContent(){
  if(!state.user)return
  const token=++state.routeToken
  const path=currentPath()==='/login'?'/dashboard':currentPath()
  if(!routeAllowed(path)){renderUnauthorized();return}
  const meta=ROUTE_META[path]||['Workforce OS','Employee workspace']
  document.title=`${meta[0]} · ${CONFIG.APP_NAME}`
  setPage(loadingCard(`Loading ${meta[0]}...`))
  await withPageLoad(async()=>{
    if(token!==state.routeToken)return
    switch(path){
      case '/dashboard':return renderDashboard()
      case '/attendance':return renderAttendance()
      case '/tasks':return renderTasks()
      case '/reports':return renderReports()
      case '/projects':return renderProjects()
      case '/my-projects':return renderMyProjects()
      case '/leave':return renderLeave()
      case '/performance':return renderPerformance()
      case '/announcements':return renderAnnouncements()
      case '/messages':return renderMessages()
      case '/notifications':return renderNotifications()
      case '/documents':return renderGeneric('documents')
      case '/training':return renderGeneric('training')
      case '/profile':return renderProfile()
      case '/settings':return renderPreferences()
      case '/help':return renderHelp()
      case '/diagnostics':return renderDiagnostics()
      case '/team':return renderEmployees({teamOnly:true})
      case '/team-attendance':return renderAttendance({manage:true})
      case '/team-workload':return renderTasks({workload:true})
      case '/report-review':return renderReports({review:true})
      case '/leave-approvals':return renderLeave({manage:true})
      case '/employees':return renderEmployees()
      case '/attendance-management':return renderAttendance({manage:true})
      case '/attendance-corrections':return renderAttendance({corrections:true})
      case '/leave-management':return renderLeave({manage:true})
      case '/holidays':return renderGeneric('holidays')
      case '/shifts':return renderGeneric('shifts')
      case '/onboarding':return renderGeneric('onboarding')
      case '/offboarding':return renderGeneric('offboarding')
      case '/assets':return renderGeneric('assets')
      case '/admin/departments':return renderGeneric('departments')
      case '/admin/designations':return renderGeneric('designations')
      case '/admin/roles':return renderGeneric('roles')
      case '/admin/permissions':return renderPermissions()
      case '/admin/audit-logs':return renderGeneric('audit_logs')
      case '/admin/integrations':return renderGeneric('integrations')
      case '/admin/settings':return renderGeneric('settings')
      default:setPage(`<div class="not-found"><div><h1>404</h1><p>The requested page was not found.</p>${button('Open dashboard','not-found-home')}</div></div>`);document.querySelector('[data-action="not-found-home"]')?.addEventListener('click',()=>go('/dashboard'))
    }
  })
}

async function renderRoute(){
  const path=currentPath()
  if(path==='/login'){
    if(state.user){go('/dashboard');return}
    renderLogin();return
  }
  if(!state.user){location.hash='/login';renderLogin();return}
  renderShell()
  await renderRouteContent()
}

function bindActivityTimeout(){
  ;['pointerdown','keydown','touchstart','scroll'].forEach(eventName=>window.addEventListener(eventName,()=>{state.lastActivity=Date.now()},{passive:true}))
  setInterval(()=>{
    if(state.user&&Date.now()-state.lastActivity>=Math.max(5,Number(CONFIG.SESSION_TIMEOUT_MINUTES||480))*60000){toast('Your session expired due to inactivity.','info');signOut()}
  },60000)
}

function bindKeyboardShortcuts(){
  const typing=target=>{
    const tag=target?.tagName
    return tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||target?.isContentEditable
  }
  window.addEventListener('keydown',event=>{
    if(!state.user||event.metaKey||event.ctrlKey||event.altKey)return
    if(typing(event.target)){
      if(event.key==='Escape')event.target.blur()
      return
    }
    const map={m:'/messages',d:'/dashboard',t:'/tasks',a:'/attendance',p:'/profile',n:'/notifications'}
    if(event.key==='/'){event.preventDefault();document.querySelector('#global-search')?.focus();return}
    if(event.key==='?'){event.preventDefault();showShortcutHelp();return}
    if(event.key==='r'){event.preventDefault();renderRouteContent();toast('Page refreshed.','info');return}
    const target=map[event.key.toLowerCase()]
    if(target){event.preventDefault();go(target)}
  })
}

function showShortcutHelp(){
  openModal({
    title:'Keyboard shortcuts',
    description:'Available when no text field is focused.',
    body:`<div class="detail-grid">${[
      ['/','Focus the search box'],['d','Dashboard'],['m','Messages'],['t','My Tasks'],
      ['a','Attendance'],['n','Notifications'],['p','My Profile'],['r','Reload the current page'],
      ['Esc','Close a dialog'],['?','Show this help']
    ].map(([key,description])=>`<div class="detail-block"><label>${esc(key)}</label><div>${esc(description)}</div></div>`).join('')}</div>`,
    footer:`<button class="button secondary" data-close-modal>Close</button>`,
    onReady(root){root.querySelectorAll('[data-close-modal]').forEach(b=>b.addEventListener('click',closeModal))}
  })
}

async function initialize(){
  // Printed so you can confirm which build a deployment is actually serving.
  console.log(`%c${CONFIG.APP_NAME} — Build ${CONFIG.BUILD_VERSION}`,'background:#4f46e5;color:#fff;padding:3px 9px;border-radius:4px;font-weight:600')
  const savedTheme=localStorage.getItem(STORAGE_THEME)
  const dark=savedTheme?savedTheme==='dark':window.matchMedia?.('(prefers-color-scheme: dark)').matches
  document.documentElement.classList.toggle('dark',dark)
  state.sidebarCollapsed=localStorage.getItem('itcyber-sidebar-collapsed')==='true'
  try{state.user=await loadProfile()}
  catch(error){console.error(error);if(!CONFIG.DEMO_MODE)repository.saveSession(null);state.user=null}
  state.loading=false
  if(!location.hash)location.hash=state.user?'/dashboard':'/login'
  await renderRoute()
  bindActivityTimeout()
  bindKeyboardShortcuts()
}

window.addEventListener('hashchange',renderRoute)
window.addEventListener('keydown',event=>{if(event.key==='Escape')closeModal()})
initialize()
