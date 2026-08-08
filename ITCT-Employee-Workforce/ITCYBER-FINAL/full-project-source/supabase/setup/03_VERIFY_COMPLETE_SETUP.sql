-- ITCYBER Workforce OS verification. Run in Supabase SQL Editor.

select
  'DATABASE_COUNTS' as check_name,
  (select count(*) from workforce.roles) as roles,
  (select count(*) from workforce.permissions) as permissions,
  (select count(*) from workforce.departments) as departments,
  (select count(*) from workforce.designations) as designations,
  (select count(*) from workforce.shifts) as shifts,
  (select count(*) from workforce.leave_types) as leave_types,
  (select count(*) from workforce.employees) as employees,
  (select count(*) from workforce.teams) as teams,
  (select count(*) from storage.buckets where id like 'wos-%') as storage_buckets;

select
  e.employee_id,
  e.full_name,
  e.company_email,
  r.name as role,
  d.name as department,
  dg.title as designation,
  s.name as shift,
  e.account_status,
  manager.full_name as reporting_manager,
  leader.full_name as team_leader,
  (e.auth_user_id is not null) as auth_linked
from workforce.employees e
join workforce.roles r on r.id = e.role_id
left join workforce.departments d on d.id = e.department_id
left join workforce.designations dg on dg.id = e.designation_id
left join workforce.shifts s on s.id = e.shift_id
left join workforce.employees manager on manager.id = e.reporting_manager_id
left join workforce.employees leader on leader.id = e.team_leader_id
order by e.employee_id;

select
  t.name as team,
  d.name as department,
  lead.full_name as team_leader,
  count(tm.employee_id) as members
from workforce.teams t
left join workforce.departments d on d.id = t.department_id
left join workforce.employees lead on lead.id = t.team_leader_id
left join workforce.team_members tm on tm.team_id = t.id
group by t.id, t.name, d.name, lead.full_name
order by t.name;

select id, name, public, file_size_limit
from storage.buckets
where id like 'wos-%'
order by id;

select
  schemaname,
  tablename,
  rowsecurity
from pg_tables
where schemaname = 'workforce'
order by tablename;

select
  count(*) as workforce_rls_policy_count
from pg_policies
where schemaname = 'workforce';

select
  count(*) as auth_users_created
from auth.users
where email in (
  'admin@itcyber.in',
  'hr@itcyber.in',
  'sales.manager@itcyber.in',
  'sales.lead@itcyber.in',
  'bde@itcyber.in',
  'dev.manager@itcyber.in',
  'dev.lead@itcyber.in',
  'developer@itcyber.in'
);
