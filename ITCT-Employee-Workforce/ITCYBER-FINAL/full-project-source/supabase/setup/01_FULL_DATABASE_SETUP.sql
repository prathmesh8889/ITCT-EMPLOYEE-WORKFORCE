-- ================================================================
-- ITCYBER Workforce OS - COMPLETE SUPABASE DATABASE SETUP
-- Target project: tewkazdortmrdwacwsjb
-- Run once in Supabase Dashboard > SQL Editor > New query
-- This creates the isolated workforce schema, tables, functions,
-- RLS policies, private storage buckets, realtime and seed data.
-- ================================================================
begin;
-- ITCYBER Workforce OS
-- Complete Supabase/Postgres schema, indexes, RLS, storage policies and security helpers.

create extension if not exists pgcrypto;
create schema if not exists workforce;
grant usage on schema workforce to authenticated, service_role;
alter role authenticator set pgrst.db_schemas = 'public,storage,graphql_public,workforce';
notify pgrst, 'reload config';

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Core organization and authorization tables
-- -----------------------------------------------------------------------------
create table if not exists workforce.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  description text,
  configurable boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.permissions (
  id uuid primary key default gen_random_uuid(),
  module text not null,
  permission text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists workforce.role_permissions (
  id uuid not null default gen_random_uuid() unique,
  role_id uuid not null references workforce.roles(id) on delete cascade,
  permission_id uuid not null references workforce.permissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_id, permission_id)
);

create table if not exists workforce.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  manager_employee_id uuid,
  status text not null default 'Active' check (status in ('Active','Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.designations (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references workforce.departments(id) on delete set null,
  title text not null,
  prefix text not null,
  status text not null default 'Active' check (status in ('Active','Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_id, title)
);

create table if not exists workforce.shifts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  start_time time not null,
  end_time time not null,
  grace_minutes integer not null default 15 check (grace_minutes >= 0),
  half_day_threshold_minutes integer not null default 240 check (half_day_threshold_minutes > 0),
  min_hours numeric(5,2) not null default 8 check (min_hours >= 0),
  overtime_threshold_minutes integer not null default 480 check (overtime_threshold_minutes >= 0),
  weekly_off_days integer[] not null default array[0],
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.employees (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  employee_id text not null unique,
  full_name text not null,
  profile_photo_url text,
  personal_email text,
  company_email text not null unique,
  mobile_number text,
  alternative_mobile_number text,
  emergency_contact_name text,
  emergency_contact_number text,
  date_of_birth date,
  gender text,
  current_address text,
  permanent_address text,
  joining_date date not null,
  department_id uuid references workforce.departments(id) on delete set null,
  designation_id uuid references workforce.designations(id) on delete set null,
  role_id uuid not null references workforce.roles(id) on delete restrict,
  reporting_manager_id uuid references workforce.employees(id) on delete set null,
  team_leader_id uuid references workforce.employees(id) on delete set null,
  employment_type text not null default 'Full Time' check (employment_type in ('Full Time','Part Time','Intern','Contract','Freelancer','Probation')),
  work_location text,
  work_mode text not null default 'Office' check (work_mode in ('Office','Work From Home','Hybrid','Client Location','Field Work')),
  shift_id uuid references workforce.shifts(id) on delete set null,
  probation_start_date date,
  probation_end_date date,
  confirmation_date date,
  salary_structure_reference text,
  skills jsonb not null default '[]'::jsonb,
  experience text,
  education text,
  notes text,
  account_status text not null default 'invited' check (account_status in ('invited','active','suspended','on_leave','resigned','terminated','deactivated')),
  last_login_at timestamptz,
  created_by uuid references workforce.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table workforce.departments
  drop constraint if exists departments_manager_employee_id_fkey;
alter table workforce.departments
  add constraint departments_manager_employee_id_fkey foreign key (manager_employee_id) references workforce.employees(id) on delete set null;

create table if not exists workforce.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  department_id uuid references workforce.departments(id) on delete cascade,
  team_leader_id uuid references workforce.employees(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (department_id, name)
);

create table if not exists workforce.team_members (
  team_id uuid not null references workforce.teams(id) on delete cascade,
  employee_id uuid not null references workforce.employees(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, employee_id)
);

-- -----------------------------------------------------------------------------
-- Attendance and corrections
-- -----------------------------------------------------------------------------
create table if not exists workforce.attendance_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references workforce.employees(id) on delete restrict,
  attendance_date date not null,
  clock_in_at timestamptz,
  clock_out_at timestamptz,
  break_started_at timestamptz,
  break_minutes integer not null default 0 check (break_minutes >= 0),
  total_minutes integer not null default 0 check (total_minutes >= 0),
  net_minutes integer not null default 0 check (net_minutes >= 0),
  shift_id uuid references workforce.shifts(id) on delete set null,
  status text not null default 'Present' check (status in ('Present','Absent','Late','Half Day','On Leave','Holiday','Weekly Off','Work From Home','Client Meeting','Field Work','Missed Clock Out')),
  work_mode text not null default 'Office' check (work_mode in ('Office','Work From Home','Hybrid','Client Location','Field Work')),
  late_minutes integer not null default 0 check (late_minutes >= 0),
  early_logout_minutes integer not null default 0 check (early_logout_minutes >= 0),
  overtime_minutes integer not null default 0 check (overtime_minutes >= 0),
  clock_in_note text,
  clock_out_note text,
  device_information jsonb not null default '{}'::jsonb,
  ip_address inet,
  location_data jsonb,
  approval_status text not null default 'auto_approved',
  correction_status text,
  correction_note text,
  report_pending boolean not null default false,
  manager_comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, attendance_date)
);

create table if not exists workforce.break_sessions (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references workforce.attendance_records(id) on delete cascade,
  employee_id uuid not null references workforce.employees(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_minutes integer not null default 0,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists workforce.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid references workforce.attendance_records(id) on delete set null,
  employee_id uuid not null references workforce.employees(id) on delete restrict,
  attendance_date date not null,
  requested_clock_in timestamptz,
  requested_clock_out timestamptz,
  requested_status text,
  reason text not null,
  status text not null default 'Pending' check (status in ('Pending','Approved','Rejected')),
  manager_comment text,
  hr_comment text,
  reviewed_by uuid references workforce.employees(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Projects, tasks and reports
-- -----------------------------------------------------------------------------
create table if not exists workforce.projects (
  id uuid primary key default gen_random_uuid(),
  project_code text not null unique,
  project_name text not null,
  client_name text not null,
  client_contact_reference text,
  project_manager_id uuid references workforce.employees(id) on delete set null,
  project_manager_name text,
  department_id uuid references workforce.departments(id) on delete set null,
  department_name text,
  team_member_ids jsonb not null default '[]'::jsonb,
  start_date date,
  target_delivery_date date,
  actual_completion_date date,
  status text not null default 'Planning' check (status in ('Planning','Requirement Gathering','Development','Internal Testing','Client Review','Changes Requested','Completed','On Hold','Cancelled')),
  priority text not null default 'Medium' check (priority in ('Low','Medium','High','Urgent')),
  description text,
  scope text,
  budget_reference text,
  payment_status text,
  milestones jsonb not null default '[]'::jsonb,
  documents jsonb not null default '[]'::jsonb,
  demo_link text,
  production_link text,
  git_repository text,
  supabase_project_reference text,
  netlify_project_reference text,
  internal_notes text,
  created_by uuid references workforce.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.project_members (
  project_id uuid not null references workforce.projects(id) on delete cascade,
  employee_id uuid not null references workforce.employees(id) on delete cascade,
  role_name text,
  joined_at timestamptz not null default now(),
  primary key (project_id, employee_id)
);

create table if not exists workforce.tasks (
  id uuid primary key default gen_random_uuid(),
  task_code text not null unique,
  title text not null,
  description text,
  department_id uuid references workforce.departments(id) on delete set null,
  department_name text,
  project_id uuid references workforce.projects(id) on delete set null,
  project_name text,
  client_name text,
  assigned_by uuid not null references workforce.employees(id) on delete restrict,
  assigned_by_name text,
  assigned_to uuid not null references workforce.employees(id) on delete restrict,
  assigned_to_name text,
  team_id uuid references workforce.teams(id) on delete set null,
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  status text not null default 'not_started' check (status in ('not_started','in_progress','on_hold','blocked','under_review','completed','reopened','cancelled')),
  start_date date,
  due_date date,
  estimated_hours numeric(8,2) not null default 0,
  actual_hours numeric(8,2) not null default 0,
  progress integer not null default 0 check (progress between 0 and 100),
  checklist jsonb not null default '[]'::jsonb,
  dependencies jsonb not null default '[]'::jsonb,
  labels jsonb not null default '[]'::jsonb,
  attachments jsonb not null default '[]'::jsonb,
  reference_links jsonb not null default '[]'::jsonb,
  comments jsonb not null default '[]'::jsonb,
  approval_required boolean not null default false,
  completion_proof text,
  manager_review text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references workforce.tasks(id) on delete cascade,
  employee_id uuid not null references workforce.employees(id) on delete restrict,
  comment text not null,
  mentions jsonb not null default '[]'::jsonb,
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.daily_reports (
  id uuid primary key default gen_random_uuid(),
  report_date date not null,
  employee_id uuid not null references workforce.employees(id) on delete restrict,
  employee_name text,
  department_id uuid references workforce.departments(id) on delete set null,
  department_name text,
  project_id uuid references workforce.projects(id) on delete set null,
  project_name text,
  task_ids jsonb not null default '[]'::jsonb,
  work_completed text not null default '',
  pending_work text not null default '',
  work_in_progress text not null default '',
  blockers text not null default '',
  support_required text not null default '',
  tomorrow_plan text not null default '',
  productive_hours numeric(5,2) not null default 0,
  additional_comments text not null default '',
  external_links jsonb not null default '[]'::jsonb,
  department_data jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','submitted','under_review','approved','changes_requested','rejected','resubmitted')),
  reviewer_id uuid references workforce.employees(id) on delete set null,
  review_date timestamptz,
  manager_comment text,
  quality_rating integer check (quality_rating between 1 and 5),
  productivity_rating integer check (productivity_rating between 1 and 5),
  rework_required boolean not null default false,
  rework_deadline date,
  reopened_by uuid references workforce.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, report_date)
);

create table if not exists workforce.report_attachments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references workforce.daily_reports(id) on delete cascade,
  employee_id uuid not null references workforce.employees(id) on delete restrict,
  file_name text not null,
  storage_path text not null,
  file_type text,
  file_size bigint,
  created_at timestamptz not null default now()
);

create table if not exists workforce.report_templates (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references workforce.departments(id) on delete cascade,
  name text not null,
  fields jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_id, name)
);

-- -----------------------------------------------------------------------------
-- Leave, announcements and notifications
-- -----------------------------------------------------------------------------
create table if not exists workforce.leave_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  default_days numeric(6,2) not null default 0,
  requires_attachment boolean not null default false,
  is_paid boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists workforce.leave_balances (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references workforce.employees(id) on delete cascade,
  leave_type_id uuid not null references workforce.leave_types(id) on delete cascade,
  year integer not null,
  allocated_days numeric(6,2) not null default 0,
  used_days numeric(6,2) not null default 0,
  pending_days numeric(6,2) not null default 0,
  updated_at timestamptz not null default now(),
  unique (employee_id, leave_type_id, year)
);

create table if not exists workforce.leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references workforce.employees(id) on delete restrict,
  employee_name text,
  leave_type_id uuid references workforce.leave_types(id) on delete set null,
  leave_type text not null,
  start_date date not null,
  end_date date not null,
  number_of_days numeric(6,2) not null,
  half_day_session text,
  reason text not null,
  contact_during_leave text,
  handover_details text,
  backup_employee text,
  backup_employee_id uuid references workforce.employees(id) on delete set null,
  attachment_path text,
  manager_comment text,
  hr_comment text,
  status text not null default 'submitted' check (status in ('draft','submitted','manager_approved','manager_rejected','hr_approved','hr_rejected','cancelled')),
  manager_reviewed_by uuid references workforce.employees(id) on delete set null,
  manager_reviewed_at timestamptz,
  hr_reviewed_by uuid references workforce.employees(id) on delete set null,
  hr_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists workforce.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  category text not null default 'General',
  priority text not null default 'Normal',
  audience text not null default 'All Employees',
  department_id uuid references workforce.departments(id) on delete set null,
  department_name text,
  role_id uuid references workforce.roles(id) on delete set null,
  specific_employee_ids jsonb not null default '[]'::jsonb,
  publish_date date not null default current_date,
  expiry_date date,
  attachment_path text,
  created_by uuid references workforce.employees(id) on delete set null,
  created_by_name text,
  read_confirmation_required boolean not null default false,
  read_by jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.announcement_receipts (
  announcement_id uuid not null references workforce.announcements(id) on delete cascade,
  employee_id uuid not null references workforce.employees(id) on delete cascade,
  received_at timestamptz not null default now(),
  opened_at timestamptz,
  confirmed_at timestamptz,
  primary key (announcement_id, employee_id)
);

create table if not exists workforce.notifications (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references workforce.employees(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  link text,
  metadata jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Performance, documents, assets and HR operations
-- -----------------------------------------------------------------------------
create table if not exists workforce.performance_reviews (
  id uuid primary key default gen_random_uuid(),
  review_period text not null,
  reviewer_id uuid references workforce.employees(id) on delete set null,
  employee_id uuid not null references workforce.employees(id) on delete cascade,
  goals text,
  achievements text,
  strengths text,
  improvement_areas text,
  final_rating numeric(3,2) check (final_rating between 0 and 5),
  employee_comment text,
  manager_comment text,
  hr_comment text,
  metrics jsonb not null default '{}'::jsonb,
  status text not null default 'Draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.company_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  description text,
  storage_path text,
  external_url text,
  visibility text not null default 'All Employees',
  department_id uuid references workforce.departments(id) on delete set null,
  role_id uuid references workforce.roles(id) on delete set null,
  status text not null default 'Published' check (status in ('Draft','Published','Archived')),
  version text,
  expiry_date date,
  uploaded_by uuid references workforce.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.employee_documents (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references workforce.employees(id) on delete cascade,
  document_type text not null,
  title text not null,
  storage_path text not null,
  is_confidential boolean not null default true,
  issued_date date,
  expiry_date date,
  uploaded_by uuid references workforce.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.assets (
  id uuid primary key default gen_random_uuid(),
  asset_id text not null unique,
  type text not null,
  name text not null,
  brand text,
  model text,
  serial_number text unique,
  condition text,
  purchase_date date,
  assigned_to text,
  assigned_employee_id uuid references workforce.employees(id) on delete set null,
  issue_date date,
  return_date date,
  return_status text,
  damage_notes text,
  attachment_path text,
  status text not null default 'Available',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.asset_assignments (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references workforce.assets(id) on delete cascade,
  employee_id uuid not null references workforce.employees(id) on delete restrict,
  issue_date date not null,
  expected_return_date date,
  actual_return_date date,
  condition_at_issue text,
  condition_at_return text,
  issued_by uuid references workforce.employees(id) on delete set null,
  returned_to uuid references workforce.employees(id) on delete set null,
  status text not null default 'Assigned',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.onboarding_checklists (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid references workforce.employees(id) on delete cascade,
  employee text,
  checklist jsonb not null default '{}'::jsonb,
  completion integer not null default 0 check (completion between 0 and 100),
  pending text,
  status text not null default 'Not Started',
  owner_id uuid references workforce.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.offboarding_checklists (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid references workforce.employees(id) on delete cascade,
  employee text,
  resignation_recorded boolean not null default false,
  notice_period text,
  last_working_date date,
  handover_status text,
  assets_returned boolean not null default false,
  access_revoked boolean not null default false,
  checklist jsonb not null default '{}'::jsonb,
  status text not null default 'Initiated',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.holidays (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  date date not null,
  type text not null default 'Company Holiday',
  department_id uuid references workforce.departments(id) on delete cascade,
  is_optional boolean not null default false,
  created_at timestamptz not null default now(),
  unique (date, department_id)
);

create table if not exists workforce.training_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  department text,
  department_id uuid references workforce.departments(id) on delete set null,
  assigned_employee_ids jsonb not null default '[]'::jsonb,
  due_date date,
  progress text,
  status text not null default 'Assigned',
  external_url text,
  storage_path text,
  created_by uuid references workforce.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.company_settings (
  id uuid primary key default gen_random_uuid(),
  "group" text not null,
  key text not null unique,
  value jsonb not null default 'null'::jsonb,
  description text,
  is_secret boolean not null default false,
  updated_by uuid references workforce.employees(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists workforce.integrations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  type text,
  status text not null default 'Disconnected',
  config jsonb not null default '{}'::jsonb,
  last_sync timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workforce.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_employee_id uuid references workforce.employees(id) on delete set null,
  actor text,
  action text not null,
  entity_type text not null,
  entity_id text,
  old_value jsonb,
  new_value jsonb,
  timestamp timestamptz not null default now(),
  ip_address inet,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb
);

-- -----------------------------------------------------------------------------
-- Indexes
-- -----------------------------------------------------------------------------
create index if not exists idx_employees_auth_user on workforce.employees(auth_user_id);
create index if not exists idx_employees_department on workforce.employees(department_id);
create index if not exists idx_employees_manager on workforce.employees(reporting_manager_id);
create index if not exists idx_employees_status on workforce.employees(account_status);
create index if not exists idx_attendance_employee_date on workforce.attendance_records(employee_id, attendance_date desc);
create index if not exists idx_attendance_date_status on workforce.attendance_records(attendance_date, status);
create index if not exists idx_tasks_assigned_to_status on workforce.tasks(assigned_to, status);
create index if not exists idx_tasks_department_status on workforce.tasks(department_id, status);
create index if not exists idx_tasks_due_date on workforce.tasks(due_date) where status not in ('completed','cancelled');
create index if not exists idx_reports_employee_date on workforce.daily_reports(employee_id, report_date desc);
create index if not exists idx_reports_status on workforce.daily_reports(status, report_date desc);
create index if not exists idx_leave_employee_status on workforce.leave_requests(employee_id, status);
create index if not exists idx_leave_dates on workforce.leave_requests(start_date, end_date);
create index if not exists idx_notifications_employee_unread on workforce.notifications(employee_id, is_read, created_at desc);
create index if not exists idx_audit_timestamp on workforce.audit_logs(timestamp desc);
create index if not exists idx_project_members_employee on workforce.project_members(employee_id, project_id);

-- -----------------------------------------------------------------------------
-- Timestamp triggers
-- -----------------------------------------------------------------------------
create or replace function app_private.set_updated_at()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function app_private.set_updated_at() from public;

do $$
declare t text;
begin
  foreach t in array array[
    'roles','departments','designations','shifts','employees','attendance_records','attendance_corrections','projects','tasks','task_comments',
    'daily_reports','report_templates','leave_balances','leave_requests','announcements','performance_reviews','company_documents','employee_documents',
    'assets','asset_assignments','onboarding_checklists','offboarding_checklists','training_items','company_settings','integrations'
  ] loop
    execute format('drop trigger if exists set_updated_at on workforce.%I', t);
    execute format('create trigger set_updated_at before update on workforce.%I for each row execute function app_private.set_updated_at()', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Authorization helper functions (private schema only)
-- -----------------------------------------------------------------------------
create or replace function app_private.current_employee_id()
returns uuid
language plpgsql
stable
security definer
set search_path = workforce, auth, pg_temp
as $$
declare result uuid;
begin
  if auth.uid() is null then return null; end if;
  select e.id into result
  from workforce.employees e
  where e.auth_user_id = auth.uid()
    and e.account_status in ('active','on_leave')
  limit 1;
  return result;
end;
$$;

create or replace function app_private.current_role_code()
returns text
language plpgsql
stable
security definer
set search_path = workforce, auth, pg_temp
as $$
declare result text;
begin
  if auth.uid() is null then return null; end if;
  select r.code into result
  from workforce.employees e
  join workforce.roles r on r.id = e.role_id
  where e.auth_user_id = auth.uid()
    and e.account_status in ('active','on_leave')
  limit 1;
  return result;
end;
$$;

create or replace function app_private.current_department_id()
returns uuid
language plpgsql
stable
security definer
set search_path = workforce, auth, pg_temp
as $$
declare result uuid;
begin
  if auth.uid() is null then return null; end if;
  select e.department_id into result
  from workforce.employees e
  where e.auth_user_id = auth.uid()
    and e.account_status in ('active','on_leave')
  limit 1;
  return result;
end;
$$;

create or replace function app_private.is_active_employee()
returns boolean
language sql
stable
security definer
set search_path = workforce, auth, pg_temp
as $$
  select exists (
    select 1 from workforce.employees e
    where e.auth_user_id = auth.uid()
      and e.account_status in ('active','on_leave')
  );
$$;

create or replace function app_private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = workforce, auth, pg_temp
as $$
  select coalesce(app_private.current_role_code() = 'super_admin', false);
$$;

create or replace function app_private.is_hr_or_admin()
returns boolean
language sql
stable
security definer
set search_path = workforce, auth, pg_temp
as $$
  select coalesce(app_private.current_role_code() in ('super_admin','hr_admin'), false);
$$;

create or replace function app_private.is_manager()
returns boolean
language sql
stable
security definer
set search_path = workforce, auth, pg_temp
as $$
  select coalesce(app_private.current_role_code() in ('super_admin','department_manager','team_leader'), false);
$$;

create or replace function app_private.can_manage_employee(target_employee_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = workforce, auth, pg_temp
as $$
declare
  current_id uuid;
  v_current_role text;
  current_department uuid;
  target_department uuid;
  target_manager uuid;
  target_leader uuid;
  can_manage_all boolean := false;
  can_view_team boolean := false;
begin
  current_id := app_private.current_employee_id();
  if current_id is null then return false; end if;
  if current_id = target_employee_id then return true; end if;
  v_current_role := app_private.current_role_code();
  select
    bool_or(p.permission = 'employees.manage'),
    bool_or(p.permission = 'team.view')
  into can_manage_all, can_view_team
  from workforce.employees e
  left join workforce.role_permissions rp on rp.role_id = e.role_id
  left join workforce.permissions p on p.id = rp.permission_id
  where e.id = current_id;
  if v_current_role in ('super_admin','hr_admin') or coalesce(can_manage_all, false) then return true; end if;
  if v_current_role not in ('department_manager','team_leader') and not coalesce(can_view_team, false) then return false; end if;
  current_department := app_private.current_department_id();
  select department_id, reporting_manager_id, team_leader_id
    into target_department, target_manager, target_leader
  from workforce.employees where id = target_employee_id;
  return target_department = current_department or target_manager = current_id or target_leader = current_id;
end;
$$;

create or replace function app_private.has_permission(permission_code text)
returns boolean
language sql
stable
security definer
set search_path = workforce, auth, pg_temp
as $$
  select app_private.is_super_admin() or exists (
    select 1
    from workforce.employees e
    join workforce.role_permissions rp on rp.role_id = e.role_id
    join workforce.permissions p on p.id = rp.permission_id
    where e.auth_user_id = auth.uid()
      and e.account_status in ('active','on_leave')
      and p.permission = permission_code
  );
$$;

revoke all on all functions in schema app_private from public, anon;
grant usage on schema app_private to authenticated;
grant execute on function app_private.current_employee_id() to authenticated;
grant execute on function app_private.current_role_code() to authenticated;
grant execute on function app_private.current_department_id() to authenticated;
grant execute on function app_private.is_active_employee() to authenticated;
grant execute on function app_private.is_super_admin() to authenticated;
grant execute on function app_private.is_hr_or_admin() to authenticated;
grant execute on function app_private.is_manager() to authenticated;
grant execute on function app_private.can_manage_employee(uuid) to authenticated;
grant execute on function app_private.has_permission(text) to authenticated;

-- -----------------------------------------------------------------------------
-- Data integrity triggers
-- -----------------------------------------------------------------------------
create or replace function app_private.protect_attendance_self_edit()
returns trigger
language plpgsql
security invoker
set search_path = workforce, auth, pg_temp
as $$
begin
  if app_private.is_hr_or_admin() then return new; end if;
  if old.employee_id <> app_private.current_employee_id() then raise exception 'Attendance record is not owned by current employee'; end if;
  if old.attendance_date <> current_date then raise exception 'Past attendance requires HR correction approval'; end if;
  if new.employee_id <> old.employee_id or new.attendance_date <> old.attendance_date then raise exception 'Employee and date cannot be changed'; end if;
  return new;
end;
$$;

drop trigger if exists protect_attendance_self_edit on workforce.attendance_records;
create trigger protect_attendance_self_edit before update on workforce.attendance_records
for each row execute function app_private.protect_attendance_self_edit();

create or replace function app_private.protect_task_employee_edit()
returns trigger
language plpgsql
security invoker
set search_path = workforce, auth, pg_temp
as $$
begin
  if app_private.is_manager() then return new; end if;
  if old.assigned_to <> app_private.current_employee_id() then raise exception 'Task is not assigned to current employee'; end if;
  if new.assigned_to <> old.assigned_to or new.assigned_by <> old.assigned_by or new.department_id is distinct from old.department_id
     or new.project_id is distinct from old.project_id or new.title <> old.title or new.description is distinct from old.description
     or new.priority <> old.priority or new.due_date is distinct from old.due_date then
    raise exception 'Employee can update only progress, status, checklist, proof, hours and comments';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_task_employee_edit on workforce.tasks;
create trigger protect_task_employee_edit before update on workforce.tasks
for each row execute function app_private.protect_task_employee_edit();

create or replace function app_private.protect_report_edit()
returns trigger
language plpgsql
security invoker
set search_path = workforce, auth, pg_temp
as $$
begin
  if app_private.is_manager() then return new; end if;
  if old.employee_id <> app_private.current_employee_id() then raise exception 'Report is not owned by current employee'; end if;
  if old.status not in ('draft','changes_requested') then raise exception 'This report is read-only'; end if;
  if new.employee_id <> old.employee_id or new.report_date <> old.report_date then raise exception 'Employee and report date cannot be changed'; end if;
  return new;
end;
$$;

drop trigger if exists protect_report_edit on workforce.daily_reports;
create trigger protect_report_edit before update on workforce.daily_reports
for each row execute function app_private.protect_report_edit();

create or replace function app_private.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception 'Audit logs are immutable';
end;
$$;

drop trigger if exists prevent_audit_update on workforce.audit_logs;
create trigger prevent_audit_update before update or delete on workforce.audit_logs
for each row execute function app_private.prevent_audit_mutation();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'roles','permissions','role_permissions','departments','designations','shifts','employees','teams','team_members','attendance_records','break_sessions',
    'attendance_corrections','projects','project_members','tasks','task_comments','daily_reports','report_attachments','report_templates','leave_types',
    'leave_balances','leave_requests','announcements','announcement_receipts','notifications','performance_reviews','company_documents','employee_documents',
    'assets','asset_assignments','onboarding_checklists','offboarding_checklists','holidays','training_items','company_settings','integrations','audit_logs'
  ] loop
    execute format('alter table workforce.%I enable row level security', t);
  end loop;
end $$;

-- Reference/authorization tables
create policy roles_select on workforce.roles for select to authenticated using (app_private.is_active_employee());
create policy roles_manage on workforce.roles for all to authenticated using (app_private.is_super_admin()) with check (app_private.is_super_admin());
create policy permissions_select on workforce.permissions for select to authenticated using (app_private.is_active_employee());
create policy permissions_manage on workforce.permissions for all to authenticated using (app_private.is_super_admin()) with check (app_private.is_super_admin());
create policy role_permissions_select on workforce.role_permissions for select to authenticated using (app_private.is_active_employee());
create policy role_permissions_manage on workforce.role_permissions for all to authenticated using (app_private.is_super_admin()) with check (app_private.is_super_admin());
create policy departments_select on workforce.departments for select to authenticated using (app_private.is_active_employee());
create policy departments_manage on workforce.departments for all to authenticated using (app_private.is_super_admin()) with check (app_private.is_super_admin());
create policy designations_select on workforce.designations for select to authenticated using (app_private.is_active_employee());
create policy designations_manage on workforce.designations for all to authenticated using (app_private.is_super_admin()) with check (app_private.is_super_admin());
create policy shifts_select on workforce.shifts for select to authenticated using (app_private.is_active_employee());
create policy shifts_manage on workforce.shifts for all to authenticated using (app_private.is_hr_or_admin()) with check (app_private.is_hr_or_admin());

-- Employees and teams
create policy employees_select on workforce.employees for select to authenticated using (app_private.can_manage_employee(id));
create policy employees_insert on workforce.employees for insert to authenticated with check (app_private.is_hr_or_admin() or app_private.has_permission('employees.manage'));
create policy employees_update on workforce.employees for update to authenticated using (app_private.is_hr_or_admin() or app_private.has_permission('employees.manage')) with check (app_private.is_hr_or_admin() or app_private.has_permission('employees.manage'));
create policy employees_delete on workforce.employees for delete to authenticated using (app_private.is_super_admin());
create policy teams_select on workforce.teams for select to authenticated using (app_private.is_active_employee());
create policy teams_manage on workforce.teams for all to authenticated using (app_private.is_manager() or app_private.has_permission('team.view')) with check (app_private.is_manager() or app_private.has_permission('team.view'));
create policy team_members_select on workforce.team_members for select to authenticated using (app_private.can_manage_employee(employee_id));
create policy team_members_manage on workforce.team_members for all to authenticated using (app_private.is_manager() or app_private.has_permission('team.view')) with check (app_private.is_manager() or app_private.has_permission('team.view'));

-- Attendance
create policy attendance_select on workforce.attendance_records for select to authenticated using (app_private.can_manage_employee(employee_id));
create policy attendance_insert on workforce.attendance_records for insert to authenticated with check (employee_id = app_private.current_employee_id() or app_private.is_hr_or_admin() or app_private.has_permission('attendance.manage'));
create policy attendance_update on workforce.attendance_records for update to authenticated using (employee_id = app_private.current_employee_id() or app_private.is_hr_or_admin() or app_private.has_permission('attendance.manage')) with check (employee_id = app_private.current_employee_id() or app_private.is_hr_or_admin() or app_private.has_permission('attendance.manage'));
create policy attendance_delete on workforce.attendance_records for delete to authenticated using (app_private.is_super_admin());
create policy breaks_select on workforce.break_sessions for select to authenticated using (app_private.can_manage_employee(employee_id));
create policy breaks_insert on workforce.break_sessions for insert to authenticated with check (employee_id = app_private.current_employee_id());
create policy breaks_update on workforce.break_sessions for update to authenticated using (employee_id = app_private.current_employee_id()) with check (employee_id = app_private.current_employee_id());
create policy corrections_select on workforce.attendance_corrections for select to authenticated using (app_private.can_manage_employee(employee_id));
create policy corrections_insert on workforce.attendance_corrections for insert to authenticated with check (employee_id = app_private.current_employee_id());
create policy corrections_update on workforce.attendance_corrections for update to authenticated using (app_private.is_hr_or_admin() or app_private.has_permission('attendance.manage')) with check (app_private.is_hr_or_admin() or app_private.has_permission('attendance.manage'));

-- Projects and tasks
create policy projects_select on workforce.projects for select to authenticated using (
  app_private.is_super_admin()
  or project_manager_id = app_private.current_employee_id()
  or department_id = app_private.current_department_id()
  or exists (select 1 from workforce.project_members pm where pm.project_id = id and pm.employee_id = app_private.current_employee_id())
);
create policy projects_manage on workforce.projects for all to authenticated using (app_private.is_manager() or app_private.has_permission('tasks.assign')) with check (app_private.is_manager() or app_private.has_permission('tasks.assign'));
create policy project_members_select on workforce.project_members for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.is_manager() or app_private.has_permission('team.view'));
create policy project_members_manage on workforce.project_members for all to authenticated using (app_private.is_manager() or app_private.has_permission('tasks.assign')) with check (app_private.is_manager() or app_private.has_permission('tasks.assign'));
create policy tasks_select on workforce.tasks for select to authenticated using (assigned_to = app_private.current_employee_id() or assigned_by = app_private.current_employee_id() or app_private.can_manage_employee(assigned_to));
create policy tasks_insert on workforce.tasks for insert to authenticated with check (app_private.is_manager() or app_private.has_permission('tasks.assign'));
create policy tasks_update on workforce.tasks for update to authenticated using (assigned_to = app_private.current_employee_id() or app_private.is_manager() or app_private.has_permission('tasks.assign')) with check (assigned_to = app_private.current_employee_id() or app_private.is_manager() or app_private.has_permission('tasks.assign'));
create policy tasks_delete on workforce.tasks for delete to authenticated using (app_private.is_manager() or app_private.has_permission('tasks.assign'));
create policy task_comments_select on workforce.task_comments for select to authenticated using (exists (select 1 from workforce.tasks t where t.id = task_id and (t.assigned_to = app_private.current_employee_id() or app_private.can_manage_employee(t.assigned_to))));
create policy task_comments_insert on workforce.task_comments for insert to authenticated with check (employee_id = app_private.current_employee_id());
create policy task_comments_update on workforce.task_comments for update to authenticated using (employee_id = app_private.current_employee_id()) with check (employee_id = app_private.current_employee_id());

-- Reports
create policy reports_select on workforce.daily_reports for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.can_manage_employee(employee_id));
create policy reports_insert on workforce.daily_reports for insert to authenticated with check (employee_id = app_private.current_employee_id());
create policy reports_update on workforce.daily_reports for update to authenticated using (employee_id = app_private.current_employee_id() or app_private.is_manager() or app_private.has_permission('reports.review')) with check (employee_id = app_private.current_employee_id() or app_private.is_manager() or app_private.has_permission('reports.review'));
create policy reports_delete on workforce.daily_reports for delete to authenticated using (app_private.is_super_admin());
create policy report_attachments_select on workforce.report_attachments for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.can_manage_employee(employee_id));
create policy report_attachments_insert on workforce.report_attachments for insert to authenticated with check (employee_id = app_private.current_employee_id());
create policy report_templates_select on workforce.report_templates for select to authenticated using (app_private.is_active_employee());
create policy report_templates_manage on workforce.report_templates for all to authenticated using (app_private.is_super_admin()) with check (app_private.is_super_admin());

-- Leave
create policy leave_types_select on workforce.leave_types for select to authenticated using (app_private.is_active_employee());
create policy leave_types_manage on workforce.leave_types for all to authenticated using (app_private.is_hr_or_admin()) with check (app_private.is_hr_or_admin());
create policy leave_balances_select on workforce.leave_balances for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.is_hr_or_admin() or app_private.has_permission('leave.manage'));
create policy leave_balances_manage on workforce.leave_balances for all to authenticated using (app_private.is_hr_or_admin() or app_private.has_permission('leave.final_approve')) with check (app_private.is_hr_or_admin() or app_private.has_permission('leave.final_approve'));
create policy leave_requests_select on workforce.leave_requests for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.can_manage_employee(employee_id));
create policy leave_requests_insert on workforce.leave_requests for insert to authenticated with check (employee_id = app_private.current_employee_id());
create policy leave_requests_update on workforce.leave_requests for update to authenticated using (employee_id = app_private.current_employee_id() or app_private.is_manager() or app_private.is_hr_or_admin() or app_private.has_permission('leave.manage')) with check (employee_id = app_private.current_employee_id() or app_private.is_manager() or app_private.is_hr_or_admin() or app_private.has_permission('leave.manage'));

-- Announcements and notifications
create policy announcements_select on workforce.announcements for select to authenticated using (app_private.is_active_employee());
create policy announcements_insert on workforce.announcements for insert to authenticated with check (app_private.current_role_code() in ('super_admin','hr_admin','department_manager') or app_private.has_permission('announcements.manage'));
create policy announcements_update on workforce.announcements for update to authenticated using (created_by = app_private.current_employee_id() or app_private.is_hr_or_admin()) with check (created_by = app_private.current_employee_id() or app_private.is_hr_or_admin());
create policy announcements_delete on workforce.announcements for delete to authenticated using (created_by = app_private.current_employee_id() or app_private.is_hr_or_admin());
create policy announcement_receipts_select on workforce.announcement_receipts for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.is_hr_or_admin());
create policy announcement_receipts_insert on workforce.announcement_receipts for insert to authenticated with check (employee_id = app_private.current_employee_id());
create policy announcement_receipts_update on workforce.announcement_receipts for update to authenticated using (employee_id = app_private.current_employee_id()) with check (employee_id = app_private.current_employee_id());
create policy notifications_select on workforce.notifications for select to authenticated using (employee_id = app_private.current_employee_id());
create policy notifications_update on workforce.notifications for update to authenticated using (employee_id = app_private.current_employee_id()) with check (employee_id = app_private.current_employee_id());
create policy notifications_insert on workforce.notifications for insert to authenticated with check (app_private.is_manager() or app_private.is_hr_or_admin());

-- Performance and files
create policy performance_select on workforce.performance_reviews for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.can_manage_employee(employee_id));
create policy performance_manage on workforce.performance_reviews for all to authenticated using (app_private.is_manager() or app_private.is_hr_or_admin() or app_private.has_permission('reports.review')) with check (app_private.is_manager() or app_private.is_hr_or_admin() or app_private.has_permission('reports.review'));
create policy company_documents_select on workforce.company_documents for select to authenticated using (status = 'Published' and app_private.is_active_employee() or app_private.is_hr_or_admin());
create policy company_documents_manage on workforce.company_documents for all to authenticated using (app_private.is_hr_or_admin() or app_private.has_permission('documents.manage')) with check (app_private.is_hr_or_admin() or app_private.has_permission('documents.manage'));
create policy employee_documents_select on workforce.employee_documents for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.is_hr_or_admin());
create policy employee_documents_manage on workforce.employee_documents for all to authenticated using (app_private.is_hr_or_admin() or app_private.has_permission('documents.manage')) with check (app_private.is_hr_or_admin() or app_private.has_permission('documents.manage'));
create policy assets_select on workforce.assets for select to authenticated using (assigned_employee_id = app_private.current_employee_id() or app_private.is_hr_or_admin());
create policy assets_manage on workforce.assets for all to authenticated using (app_private.is_hr_or_admin() or app_private.has_permission('assets.manage')) with check (app_private.is_hr_or_admin() or app_private.has_permission('assets.manage'));
create policy asset_assignments_select on workforce.asset_assignments for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.is_hr_or_admin());
create policy asset_assignments_manage on workforce.asset_assignments for all to authenticated using (app_private.is_hr_or_admin() or app_private.has_permission('assets.manage')) with check (app_private.is_hr_or_admin() or app_private.has_permission('assets.manage'));
create policy onboarding_select on workforce.onboarding_checklists for select to authenticated using (employee_id = app_private.current_employee_id() or app_private.is_hr_or_admin());
create policy onboarding_manage on workforce.onboarding_checklists for all to authenticated using (app_private.is_hr_or_admin()) with check (app_private.is_hr_or_admin());
create policy offboarding_select on workforce.offboarding_checklists for select to authenticated using (app_private.is_hr_or_admin());
create policy offboarding_manage on workforce.offboarding_checklists for all to authenticated using (app_private.is_hr_or_admin()) with check (app_private.is_hr_or_admin());
create policy holidays_select on workforce.holidays for select to authenticated using (app_private.is_active_employee());
create policy holidays_manage on workforce.holidays for all to authenticated using (app_private.is_hr_or_admin()) with check (app_private.is_hr_or_admin());
create policy training_select on workforce.training_items for select to authenticated using (app_private.is_active_employee());
create policy training_manage on workforce.training_items for all to authenticated using (app_private.is_hr_or_admin() or app_private.is_manager() or app_private.has_permission('training.manage')) with check (app_private.is_hr_or_admin() or app_private.is_manager() or app_private.has_permission('training.manage'));
create policy settings_select on workforce.company_settings for select to authenticated using (not is_secret and app_private.is_active_employee() or app_private.is_super_admin());
create policy settings_manage on workforce.company_settings for all to authenticated using (app_private.is_super_admin()) with check (app_private.is_super_admin());
create policy integrations_select on workforce.integrations for select to authenticated using (app_private.is_super_admin());
create policy integrations_manage on workforce.integrations for all to authenticated using (app_private.is_super_admin()) with check (app_private.is_super_admin());
create policy audit_select on workforce.audit_logs for select to authenticated using (app_private.is_super_admin() or app_private.has_permission('audit.view'));

-- Explicit Data API grants for projects where new tables are not auto-exposed.
grant usage on schema workforce to authenticated;
grant select, insert, update, delete on all tables in schema workforce to authenticated;
revoke all on all tables in schema workforce from anon;
alter default privileges in schema workforce grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema workforce revoke all on tables from anon;

-- -----------------------------------------------------------------------------
-- Storage buckets and object policies
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('wos-employee-documents','wos-employee-documents',false,10485760,array['application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('wos-work-proof','wos-work-proof',false,20971520,array['application/pdf','image/png','image/jpeg','application/json','text/plain','application/zip']),
  ('wos-company-documents','wos-company-documents',false,20971520,null),
  ('wos-profile-photos','wos-profile-photos',false,5242880,array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy wos_employee_docs_select on storage.objects for select to authenticated using (
  bucket_id = 'wos-employee-documents'
  and (storage.foldername(name))[1] in (
    app_private.current_employee_id()::text,
    case when app_private.is_hr_or_admin() then (storage.foldername(name))[1] else null end
  )
);
create policy wos_employee_docs_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'wos-employee-documents'
  and (app_private.is_hr_or_admin() or (storage.foldername(name))[1] = app_private.current_employee_id()::text)
);
create policy wos_employee_docs_update on storage.objects for update to authenticated using (
  bucket_id = 'wos-employee-documents' and (app_private.is_hr_or_admin() or owner_id = auth.uid())
) with check (
  bucket_id = 'wos-employee-documents' and (app_private.is_hr_or_admin() or owner_id = auth.uid())
);
create policy wos_employee_docs_delete on storage.objects for delete to authenticated using (bucket_id = 'wos-employee-documents' and app_private.is_hr_or_admin());

create policy wos_work_proof_select on storage.objects for select to authenticated using (
  bucket_id = 'wos-work-proof' and ((storage.foldername(name))[1] = app_private.current_employee_id()::text or app_private.is_manager())
);
create policy wos_work_proof_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'wos-work-proof' and (storage.foldername(name))[1] = app_private.current_employee_id()::text
);
create policy wos_work_proof_update on storage.objects for update to authenticated using (
  bucket_id = 'wos-work-proof' and owner_id = auth.uid()
) with check (bucket_id = 'wos-work-proof' and owner_id = auth.uid());
create policy wos_work_proof_delete on storage.objects for delete to authenticated using (bucket_id = 'wos-work-proof' and (owner_id = auth.uid() or app_private.is_super_admin()));

create policy wos_company_docs_storage_select on storage.objects for select to authenticated using (bucket_id = 'wos-company-documents' and app_private.is_active_employee());
create policy wos_company_docs_storage_manage on storage.objects for all to authenticated
using (bucket_id = 'wos-company-documents' and (app_private.is_hr_or_admin() or app_private.has_permission('documents.manage') or app_private.has_permission('training.manage')))
with check (bucket_id = 'wos-company-documents' and (app_private.is_hr_or_admin() or app_private.has_permission('documents.manage') or app_private.has_permission('training.manage')));

create policy wos_profile_photos_select on storage.objects for select to authenticated using (bucket_id = 'wos-profile-photos' and app_private.is_active_employee());
create policy wos_profile_photos_insert on storage.objects for insert to authenticated with check (bucket_id = 'wos-profile-photos' and (storage.foldername(name))[1] = app_private.current_employee_id()::text);
create policy wos_profile_photos_update on storage.objects for update to authenticated using (bucket_id = 'wos-profile-photos' and owner_id = auth.uid()) with check (bucket_id = 'wos-profile-photos' and owner_id = auth.uid());
create policy wos_profile_photos_delete on storage.objects for delete to authenticated using (bucket_id = 'wos-profile-photos' and (owner_id = auth.uid() or app_private.is_hr_or_admin()));

-- Realtime publication. Ignore duplicate membership safely.
do $$
begin
  begin alter publication supabase_realtime add table workforce.notifications; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table workforce.tasks; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table workforce.announcements; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table workforce.daily_reports; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table workforce.attendance_records; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table workforce.attendance_corrections; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table workforce.leave_requests; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table workforce.projects; exception when duplicate_object then null; end;
end $$;

-- -----------------------------------------------------------------------------
-- Workflow automation: audit events, notifications and leave balance updates
-- -----------------------------------------------------------------------------
create or replace function app_private.push_notification(
  target_employee_id uuid,
  notification_type text,
  notification_title text,
  notification_message text,
  notification_link text default null,
  notification_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
begin
  if target_employee_id is null then return; end if;
  insert into workforce.notifications (employee_id, type, title, message, link, metadata)
  values (target_employee_id, notification_type, notification_title, notification_message, notification_link, coalesce(notification_metadata, '{}'::jsonb));
end;
$$;

create or replace function app_private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
declare
  row_id text;
  actor_id uuid;
  actor_name text;
begin
  row_id := coalesce((case when tg_op = 'DELETE' then old.id else new.id end)::text, 'unknown');
  actor_id := app_private.current_employee_id();
  select full_name into actor_name from workforce.employees where id = actor_id;
  insert into workforce.audit_logs (
    actor_user_id, actor_employee_id, actor, action, entity_type, entity_id, old_value, new_value
  ) values (
    auth.uid(), actor_id, coalesce(actor_name, auth.uid()::text, 'system'),
    lower(tg_table_name || '.' || tg_op), tg_table_name, row_id,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else null end
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function app_private.notify_task_change()
returns trigger
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    perform app_private.push_notification(new.assigned_to, 'new_task_assigned', 'New task assigned', new.title, '/tasks', jsonb_build_object('task_id', new.id, 'task_code', new.task_code));
  elsif new.assigned_to is distinct from old.assigned_to then
    perform app_private.push_notification(new.assigned_to, 'new_task_assigned', 'Task reassigned to you', new.title, '/tasks', jsonb_build_object('task_id', new.id));
  elsif new.status is distinct from old.status then
    perform app_private.push_notification(new.assigned_to, 'task_updated', 'Task status updated', new.title || ' is now ' || replace(new.status, '_', ' '), '/tasks', jsonb_build_object('task_id', new.id, 'status', new.status));
    if new.status in ('under_review','completed') then
      perform app_private.push_notification(new.assigned_by, 'task_review', 'Task ready for review', new.title, '/tasks', jsonb_build_object('task_id', new.id));
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists notify_task_change on workforce.tasks;
create trigger notify_task_change after insert or update on workforce.tasks
for each row execute function app_private.notify_task_change();

create or replace function app_private.notify_report_change()
returns trigger
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
declare manager_id uuid;
begin
  select reporting_manager_id into manager_id from workforce.employees where id = new.employee_id;
  if (tg_op = 'INSERT' and new.status in ('submitted','resubmitted'))
     or (tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('submitted','resubmitted')) then
    perform app_private.push_notification(manager_id, 'report_submitted', 'Daily report submitted', coalesce(new.employee_name, 'Employee') || ' submitted a daily report.', '/report-review', jsonb_build_object('report_id', new.id));
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('approved','rejected','changes_requested') then
    perform app_private.push_notification(new.employee_id, 'report_' || new.status, 'Daily report ' || replace(new.status, '_', ' '), coalesce(new.manager_comment, 'Your report review has been updated.'), '/reports', jsonb_build_object('report_id', new.id));
  end if;
  return new;
end;
$$;

drop trigger if exists notify_report_change on workforce.daily_reports;
create trigger notify_report_change after insert or update on workforce.daily_reports
for each row execute function app_private.notify_report_change();

create or replace function app_private.resolve_leave_type()
returns trigger
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
begin
  if new.leave_type_id is null then
    select id into new.leave_type_id from workforce.leave_types where name = new.leave_type and is_active limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists resolve_leave_type on workforce.leave_requests;
create trigger resolve_leave_type before insert or update of leave_type on workforce.leave_requests
for each row execute function app_private.resolve_leave_type();

create or replace function app_private.process_leave_workflow()
returns trigger
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
declare
  manager_id uuid;
  default_allocation numeric(6,2) := 0;
  target_year integer := extract(year from new.start_date);
  old_pending boolean := false;
  new_pending boolean := new.status in ('submitted','manager_approved');
  old_approved boolean := false;
  new_approved boolean := new.status = 'hr_approved';
begin
  select reporting_manager_id into manager_id from workforce.employees where id = new.employee_id;
  select coalesce(default_days,0) into default_allocation from workforce.leave_types where id = new.leave_type_id;

  if new.leave_type_id is not null then
    insert into workforce.leave_balances (employee_id, leave_type_id, year, allocated_days, used_days, pending_days)
    values (new.employee_id, new.leave_type_id, target_year, default_allocation, 0, 0)
    on conflict (employee_id, leave_type_id, year) do nothing;

    if tg_op = 'INSERT' then
      if new_pending then
        update workforce.leave_balances set pending_days = greatest(0, pending_days + new.number_of_days)
        where employee_id = new.employee_id and leave_type_id = new.leave_type_id and year = target_year;
      elsif new_approved then
        update workforce.leave_balances set used_days = greatest(0, used_days + new.number_of_days)
        where employee_id = new.employee_id and leave_type_id = new.leave_type_id and year = target_year;
      end if;
    else
      old_pending := old.status in ('submitted','manager_approved');
      old_approved := old.status = 'hr_approved';
      if old_pending and not new_pending then
        update workforce.leave_balances set pending_days = greatest(0, pending_days - old.number_of_days)
        where employee_id = old.employee_id and leave_type_id = old.leave_type_id and year = extract(year from old.start_date);
      elsif not old_pending and new_pending then
        update workforce.leave_balances set pending_days = greatest(0, pending_days + new.number_of_days)
        where employee_id = new.employee_id and leave_type_id = new.leave_type_id and year = target_year;
      end if;
      if old_approved and not new_approved then
        update workforce.leave_balances set used_days = greatest(0, used_days - old.number_of_days)
        where employee_id = old.employee_id and leave_type_id = old.leave_type_id and year = extract(year from old.start_date);
      elsif not old_approved and new_approved then
        update workforce.leave_balances set used_days = greatest(0, used_days + new.number_of_days)
        where employee_id = new.employee_id and leave_type_id = new.leave_type_id and year = target_year;
      end if;
    end if;
  end if;

  if tg_op = 'INSERT' then
    perform app_private.push_notification(manager_id, 'leave_submitted', 'New leave request', coalesce(new.employee_name, 'Employee') || ' requested ' || new.leave_type || '.', '/leave-approvals', jsonb_build_object('leave_request_id', new.id));
  elsif new.status is distinct from old.status then
    perform app_private.push_notification(new.employee_id, 'leave_' || new.status, 'Leave request updated', 'Your ' || new.leave_type || ' request is now ' || replace(new.status, '_', ' ') || '.', '/leave', jsonb_build_object('leave_request_id', new.id));
    if new.status = 'manager_approved' then
      insert into workforce.notifications (employee_id, type, title, message, link, metadata)
      select e.id, 'leave_manager_approved', 'Leave requires HR decision', coalesce(new.employee_name, 'Employee') || ' has manager approval.', '/leave-management', jsonb_build_object('leave_request_id', new.id)
      from workforce.employees e join workforce.roles r on r.id = e.role_id
      where r.code in ('super_admin','hr_admin') and e.account_status in ('active','on_leave');
    end if;
    if new.status = 'hr_approved' then
      insert into workforce.attendance_records (employee_id, attendance_date, status, work_mode, approval_status)
      select new.employee_id, day::date, 'On Leave', 'Office', 'auto_approved'
      from generate_series(new.start_date::timestamp, new.end_date::timestamp, interval '1 day') day
      on conflict (employee_id, attendance_date) do update
        set status = case when workforce.attendance_records.clock_in_at is null then 'On Leave' else workforce.attendance_records.status end,
            updated_at = now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists process_leave_workflow on workforce.leave_requests;
create trigger process_leave_workflow after insert or update on workforce.leave_requests
for each row execute function app_private.process_leave_workflow();

create or replace function app_private.notify_correction_change()
returns trigger
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into workforce.notifications (employee_id, type, title, message, link, metadata)
    select e.id, 'attendance_correction_requested', 'Attendance correction requested', coalesce((select full_name from workforce.employees where id = new.employee_id), 'Employee') || ' requested an attendance correction.', '/attendance-corrections', jsonb_build_object('correction_id', new.id)
    from workforce.employees e join workforce.roles r on r.id = e.role_id
    where r.code in ('super_admin','hr_admin') and e.account_status in ('active','on_leave');
  elsif new.status is distinct from old.status then
    perform app_private.push_notification(new.employee_id, 'attendance_correction_' || lower(new.status), 'Attendance correction ' || lower(new.status), coalesce(new.hr_comment, 'Your attendance correction has been reviewed.'), '/attendance', jsonb_build_object('correction_id', new.id));
  end if;
  return new;
end;
$$;

drop trigger if exists notify_correction_change on workforce.attendance_corrections;
create trigger notify_correction_change after insert or update on workforce.attendance_corrections
for each row execute function app_private.notify_correction_change();

create or replace function app_private.notify_announcement()
returns trigger
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
begin
  insert into workforce.notifications (employee_id, type, title, message, link, metadata)
  select e.id, 'new_announcement', new.title, left(new.message, 500), '/announcements', jsonb_build_object('announcement_id', new.id)
  from workforce.employees e
  where e.account_status in ('active','on_leave')
    and (
      new.audience = 'All Employees'
      or (new.department_id is not null and e.department_id = new.department_id)
      or (new.role_id is not null and e.role_id = new.role_id)
      or (new.specific_employee_ids ? e.id::text)
    );
  return new;
end;
$$;

drop trigger if exists notify_announcement on workforce.announcements;
create trigger notify_announcement after insert on workforce.announcements
for each row execute function app_private.notify_announcement();

-- Audit the high-value mutable tables. Audit logs themselves remain immutable.
do $$
declare t text;
begin
  foreach t in array array[
    'employees','attendance_records','attendance_corrections','tasks','daily_reports','leave_requests','projects',
    'announcements','company_documents','employee_documents','assets','asset_assignments','company_settings','integrations'
  ] loop
    execute format('drop trigger if exists audit_row_change on workforce.%I', t);
    execute format('create trigger audit_row_change after insert or update or delete on workforce.%I for each row execute function app_private.audit_row_change()', t);
  end loop;
end $$;

revoke all on function app_private.push_notification(uuid,text,text,text,text,jsonb) from public, anon, authenticated;
revoke all on function app_private.audit_row_change() from public, anon, authenticated;
revoke all on function app_private.notify_task_change() from public, anon, authenticated;
revoke all on function app_private.notify_report_change() from public, anon, authenticated;
revoke all on function app_private.resolve_leave_type() from public, anon, authenticated;
revoke all on function app_private.process_leave_workflow() from public, anon, authenticated;
revoke all on function app_private.notify_correction_change() from public, anon, authenticated;
revoke all on function app_private.notify_announcement() from public, anon, authenticated;

-- Keep project department and member relation tables synchronized with the UI payload.
create or replace function app_private.resolve_project_relations()
returns trigger
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
begin
  if new.department_id is null and new.department_name is not null then
    select id into new.department_id from workforce.departments where name = new.department_name limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists resolve_project_relations on workforce.projects;
create trigger resolve_project_relations before insert or update of department_name, department_id on workforce.projects
for each row execute function app_private.resolve_project_relations();

create or replace function app_private.sync_project_members()
returns trigger
language plpgsql
security definer
set search_path = workforce, auth, pg_temp
as $$
declare member_text text;
begin
  delete from workforce.project_members where project_id = new.id;
  for member_text in select jsonb_array_elements_text(coalesce(new.team_member_ids, '[]'::jsonb)) loop
    begin
      insert into workforce.project_members (project_id, employee_id, role_name)
      values (new.id, member_text::uuid, 'Team Member')
      on conflict (project_id, employee_id) do nothing;
    exception when invalid_text_representation then
      null;
    end;
  end loop;
  if new.project_manager_id is not null then
    insert into workforce.project_members (project_id, employee_id, role_name)
    values (new.id, new.project_manager_id, 'Project Manager')
    on conflict (project_id, employee_id) do update set role_name = 'Project Manager';
  end if;
  return new;
end;
$$;

drop trigger if exists sync_project_members on workforce.projects;
create trigger sync_project_members after insert or update of team_member_ids, project_manager_id on workforce.projects
for each row execute function app_private.sync_project_members();

revoke all on function app_private.resolve_project_relations() from public, anon, authenticated;
revoke all on function app_private.sync_project_members() from public, anon, authenticated;

-- ================================================================
-- DEFAULT ROLES, DEPARTMENTS, DESIGNATIONS AND SETTINGS
-- ================================================================
-- Default Workforce OS configuration. Safe to run after the main migration.

insert into workforce.roles (name, code, description, configurable) values
  ('Super Admin','super_admin','Complete system access',false),
  ('HR Admin','hr_admin','Employee and HR operations',true),
  ('Department Manager','department_manager','Department operations and approvals',true),
  ('Team Leader','team_leader','Assigned team operations',true),
  ('Employee','employee','Self-service employee access',true)
on conflict (code) do update set name = excluded.name, description = excluded.description;

insert into workforce.permissions (module, permission, description) values
  ('Employees','employees.manage','Create, update and deactivate employees'),
  ('Attendance','attendance.manage','Manage attendance and corrections'),
  ('Leave','leave.manage','Manage leave requests and balances'),
  ('Tasks','tasks.assign','Create and assign tasks'),
  ('Reports','reports.review','Review and approve daily reports'),
  ('Documents','documents.manage','Manage employee and company documents'),
  ('Assets','assets.manage','Manage employee assets'),
  ('Settings','settings.manage','Manage system settings'),
  ('Audit','audit.view','View audit logs'),
  ('Team','team.view','View assigned department or team members'),
  ('Announcements','announcements.manage','Create and manage announcements'),
  ('Training','training.manage','Create and assign training'),
  ('Leave','leave.final_approve','Give final HR approval to leave requests')
on conflict (permission) do update set module = excluded.module, description = excluded.description;

insert into workforce.role_permissions (role_id, permission_id)
select r.id, p.id from workforce.roles r cross join workforce.permissions p
where r.code = 'super_admin'
on conflict do nothing;

insert into workforce.role_permissions (role_id, permission_id)
select r.id, p.id from workforce.roles r join workforce.permissions p on p.permission in ('employees.manage','attendance.manage','leave.manage','leave.final_approve','documents.manage','assets.manage','training.manage')
where r.code = 'hr_admin'
on conflict do nothing;

insert into workforce.role_permissions (role_id, permission_id)
select r.id, p.id from workforce.roles r join workforce.permissions p on p.permission in ('tasks.assign','reports.review','leave.manage','team.view','announcements.manage','training.manage')
where r.code in ('department_manager','team_leader')
on conflict do nothing;

insert into workforce.departments (name, code, status) values
  ('Management','MGT','Active'),
  ('Human Resources','HR','Active'),
  ('Sales','SAL','Active'),
  ('Lead Generation','LGE','Active'),
  ('Development','DEV','Active'),
  ('AI Automation','AIA','Active'),
  ('Digital Marketing','MKT','Active'),
  ('Customer Support','SUP','Active'),
  ('Operations','OPS','Active')
on conflict (code) do update set name = excluded.name, status = excluded.status;

insert into workforce.designations (department_id, title, prefix)
select d.id, x.title, x.prefix
from workforce.departments d
join (values
  ('Management','Managing Director','ADM'),
  ('Human Resources','HR Admin','HR'),
  ('Human Resources','HR Executive','HR'),
  ('Sales','Sales Manager','SM'),
  ('Sales','Business Development Executive','BDE'),
  ('Sales','Client Relationship Executive','CRE'),
  ('Lead Generation','Lead Generation Manager','LGM'),
  ('Lead Generation','Lead Generation Executive','LGE'),
  ('Lead Generation','Lead Researcher','LGR'),
  ('Lead Generation','Data Verification Executive','DVE'),
  ('Development','Project Manager','PM'),
  ('Development','Frontend Developer','DEV'),
  ('Development','Backend Developer','DEV'),
  ('Development','Full Stack Developer','DEV'),
  ('Development','UI/UX Designer','UIX'),
  ('Development','QA Tester','QA'),
  ('AI Automation','AI Automation Manager','AIM'),
  ('AI Automation','n8n Automation Developer','AIA'),
  ('AI Automation','AI Agent Developer','AIA'),
  ('AI Automation','Prompt Engineer','PE'),
  ('AI Automation','Integration Specialist','INT'),
  ('Digital Marketing','Marketing Manager','MM'),
  ('Digital Marketing','Social Media Manager','SMM'),
  ('Digital Marketing','Content Writer','CW'),
  ('Digital Marketing','Graphic Designer','GD'),
  ('Digital Marketing','SEO Executive','SEO'),
  ('Customer Support','Support Manager','SUP'),
  ('Customer Support','Customer Support Executive','CSE'),
  ('Customer Support','Technical Support Executive','TSE'),
  ('Operations','Operations Head','OPS')
) as x(department_name, title, prefix) on x.department_name = d.name
on conflict (department_id, title) do update set prefix = excluded.prefix;

insert into workforce.shifts (name, start_time, end_time, grace_minutes, half_day_threshold_minutes, min_hours, overtime_threshold_minutes) values
  ('General Shift','09:30','18:30',15,240,8,480),
  ('Developer Shift','10:00','19:00',15,240,8,480),
  ('Sales Shift','09:30','18:30',10,240,8,480)
on conflict (name) do update set start_time = excluded.start_time, end_time = excluded.end_time, grace_minutes = excluded.grace_minutes;

insert into workforce.leave_types (name, default_days, requires_attachment, is_paid) values
  ('Casual Leave',8,false,true),
  ('Sick Leave',6,true,true),
  ('Paid Leave',12,false,true),
  ('Unpaid Leave',0,false,false),
  ('Emergency Leave',3,false,true),
  ('Half Day',0,false,true),
  ('Work From Home',0,false,true),
  ('Compensatory Off',0,false,true)
on conflict (name) do update set default_days = excluded.default_days, requires_attachment = excluded.requires_attachment, is_paid = excluded.is_paid;

insert into workforce.company_settings ("group", key, value, description) values
  ('Company','company_name','"ITCYBER TECHNOLOGIES PVT LTD"'::jsonb,'Official company name'),
  ('Company','product_name','"ITCYBER Workforce OS"'::jsonb,'Application name'),
  ('Attendance','office_start_time','"09:30"'::jsonb,'Default office start time'),
  ('Attendance','office_end_time','"18:30"'::jsonb,'Default office end time'),
  ('Attendance','grace_period_minutes','15'::jsonb,'Late grace period'),
  ('Attendance','minimum_work_hours','8'::jsonb,'Minimum daily work hours'),
  ('Attendance','overtime_threshold_minutes','480'::jsonb,'Overtime threshold'),
  ('Regional','timezone','"Asia/Kolkata"'::jsonb,'Company timezone'),
  ('Regional','currency','"INR"'::jsonb,'Default currency'),
  ('Security','session_timeout_minutes','480'::jsonb,'Application session timeout')
on conflict (key) do update set value = excluded.value, description = excluded.description;

insert into workforce.integrations (name, type, status, config) values
  ('Supabase','Database, Auth, Storage and Realtime','Connected','{}'::jsonb),
  ('Netlify','Frontend Deployment','Ready to configure','{}'::jsonb),
  ('GitHub','Source Control','Ready to configure','{}'::jsonb),
  ('WhatsApp','Future Notification Channel','Planned','{}'::jsonb),
  ('Email','Future Notification Channel','Planned','{}'::jsonb)
on conflict (name) do update set type = excluded.type, status = excluded.status;

insert into workforce.holidays (name, date, type) values
  ('Independence Day','2026-08-15','National Holiday'),
  ('Gandhi Jayanti','2026-10-02','National Holiday'),
  ('Diwali','2026-11-08','Company Holiday')
on conflict (date, department_id) do nothing;

insert into workforce.report_templates (department_id, name, fields)
select d.id, d.name || ' Daily Report', x.fields
from workforce.departments d
join (values
  ('Sales','[{"key":"leads_contacted","label":"Leads contacted","type":"number"},{"key":"calls_completed","label":"Calls completed","type":"number"},{"key":"whatsapp_messages_sent","label":"WhatsApp messages sent","type":"number"},{"key":"proposals_shared","label":"Proposals shared","type":"number"},{"key":"meetings_booked","label":"Meetings booked","type":"number"},{"key":"clients_closed","label":"Clients closed","type":"number"},{"key":"revenue_closed","label":"Revenue closed","type":"number"}]'::jsonb),
  ('Lead Generation','[{"key":"businesses_researched","label":"Businesses researched","type":"number"},{"key":"leads_collected","label":"Leads collected","type":"number"},{"key":"qualified_leads","label":"Qualified leads","type":"number"},{"key":"duplicate_leads","label":"Duplicate leads","type":"number"},{"key":"no_website_businesses","label":"No-website businesses","type":"number"}]'::jsonb),
  ('Development','[{"key":"module_worked_on","label":"Module worked on","type":"text"},{"key":"feature_developed","label":"Feature developed","type":"text"},{"key":"bugs_fixed","label":"Bugs fixed","type":"number"},{"key":"git_commit_link","label":"Git commit link","type":"url"},{"key":"deployment_link","label":"Deployment link","type":"url"}]'::jsonb),
  ('AI Automation','[{"key":"workflow_name","label":"Workflow name","type":"text"},{"key":"nodes_added","label":"Nodes added","type":"number"},{"key":"integrations_configured","label":"Integrations configured","type":"number"},{"key":"errors_resolved","label":"Errors resolved","type":"number"},{"key":"workflow_json_uploaded","label":"Workflow JSON uploaded","type":"boolean"}]'::jsonb),
  ('Digital Marketing','[{"key":"content_created","label":"Content created","type":"number"},{"key":"posts_published","label":"Posts published","type":"number"},{"key":"reach","label":"Reach","type":"number"},{"key":"engagement","label":"Engagement","type":"number"},{"key":"leads_received","label":"Leads received","type":"number"}]'::jsonb)
) as x(department_name, fields) on x.department_name = d.name
on conflict (department_id, name) do update set fields = excluded.fields;

-- Add the two team-leader designations used by the test-user script.
insert into workforce.designations (department_id, title, prefix)
select id, 'Sales Team Leader', 'STL' from workforce.departments where code = 'SAL'
on conflict (department_id, title) do update set prefix = excluded.prefix, status = 'Active';

insert into workforce.designations (department_id, title, prefix)
select id, 'Development Team Leader', 'DTL' from workforce.departments where code = 'DEV'
on conflict (department_id, title) do update set prefix = excluded.prefix, status = 'Active';

commit;
notify pgrst, 'reload schema';

-- Quick setup result
select
  'ITCYBER_WORKFORCE_SETUP_OK' as setup_status,
  (select count(*) from workforce.roles) as roles,
  (select count(*) from workforce.departments) as departments,
  (select count(*) from workforce.designations) as designations,
  (select count(*) from workforce.shifts) as shifts,
  (select count(*) from workforce.leave_types) as leave_types,
  (select count(*) from storage.buckets where id like 'wos-%') as private_buckets;
