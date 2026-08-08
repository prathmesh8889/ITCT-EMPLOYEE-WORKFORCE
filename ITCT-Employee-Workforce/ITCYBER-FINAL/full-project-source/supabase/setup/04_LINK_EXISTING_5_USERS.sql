-- ITCYBER Workforce OS
-- Link the 5 existing Supabase Auth users to workforce.employees.
-- IMPORTANT: Run supabase/setup/01_FULL_DATABASE_SETUP.sql first.

begin;

-- Stop immediately if any Auth user from the supplied list is missing
-- or if a UID/email pair does not match auth.users.
do $$
declare
  problem_users text;
begin
  with expected(uid, email) as (
    values
      ('d0f2ebcd-f740-47c8-ad38-ffd3c1de3854'::uuid, 'connect@itcyber.in'),
      ('12a86573-14fe-4c0b-b074-fc7cde97aef1'::uuid, 'kautuk@itcyber.in'),
      ('31fef4f0-7670-4027-ae01-e3007fb12690'::uuid, 'kautukade@itcyber.in'),
      ('b524f4d8-8d45-440a-bbf8-1ff1594e04bf'::uuid, 'sales@itcyber.in'),
      ('ff71df22-f272-4728-bf1e-4ec99d2c7dcd'::uuid, 'uday@itcyber.in')
  )
  select string_agg(e.email, ', ' order by e.email)
    into problem_users
  from expected e
  left join auth.users u
    on u.id = e.uid
   and lower(u.email) = lower(e.email)
  where u.id is null;

  if problem_users is not null then
    raise exception 'Missing or mismatched Auth users: %', problem_users;
  end if;
end $$;

-- Create or update the application employee profiles.
with employee_data (
  auth_user_id,
  employee_id,
  full_name,
  company_email,
  role_code,
  department_code,
  designation_title,
  shift_name,
  work_mode,
  work_location
) as (
  values
    (
      '12a86573-14fe-4c0b-b074-fc7cde97aef1'::uuid,
      'ITC-ADM-001',
      'Kautuk Ade',
      'kautuk@itcyber.in',
      'super_admin',
      'MGT',
      'Managing Director',
      'General Shift',
      'Hybrid',
      'Yavatmal'
    ),
    (
      'd0f2ebcd-f740-47c8-ad38-ffd3c1de3854'::uuid,
      'ITC-HR-001',
      'HR Admin',
      'connect@itcyber.in',
      'hr_admin',
      'HR',
      'HR Admin',
      'General Shift',
      'Office',
      'Yavatmal'
    ),
    (
      'b524f4d8-8d45-440a-bbf8-1ff1594e04bf'::uuid,
      'ITC-SM-001',
      'Sales Manager',
      'sales@itcyber.in',
      'department_manager',
      'SAL',
      'Sales Manager',
      'Sales Shift',
      'Office',
      'Yavatmal'
    ),
    (
      '31fef4f0-7670-4027-ae01-e3007fb12690'::uuid,
      'ITC-STL-001',
      'Sales Team Leader',
      'kautukade@itcyber.in',
      'team_leader',
      'SAL',
      'Sales Team Leader',
      'Sales Shift',
      'Office',
      'Yavatmal'
    ),
    (
      'ff71df22-f272-4728-bf1e-4ec99d2c7dcd'::uuid,
      'ITC-BDE-001',
      'Uday',
      'uday@itcyber.in',
      'employee',
      'SAL',
      'Business Development Executive',
      'Sales Shift',
      'Office',
      'Yavatmal'
    )
)
insert into workforce.employees (
  auth_user_id,
  employee_id,
  full_name,
  company_email,
  joining_date,
  department_id,
  designation_id,
  role_id,
  shift_id,
  employment_type,
  work_location,
  work_mode,
  account_status,
  skills
)
select
  e.auth_user_id,
  e.employee_id,
  e.full_name,
  lower(e.company_email),
  current_date,
  d.id,
  des.id,
  r.id,
  s.id,
  'Full Time',
  e.work_location,
  e.work_mode,
  'active',
  '[]'::jsonb
from employee_data e
join workforce.roles r
  on r.code = e.role_code
join workforce.departments d
  on d.code = e.department_code
join workforce.designations des
  on des.department_id = d.id
 and des.title = e.designation_title
join workforce.shifts s
  on s.name = e.shift_name
on conflict (company_email) do update set
  auth_user_id = excluded.auth_user_id,
  employee_id = excluded.employee_id,
  full_name = excluded.full_name,
  joining_date = coalesce(workforce.employees.joining_date, excluded.joining_date),
  department_id = excluded.department_id,
  designation_id = excluded.designation_id,
  role_id = excluded.role_id,
  shift_id = excluded.shift_id,
  employment_type = excluded.employment_type,
  work_location = excluded.work_location,
  work_mode = excluded.work_mode,
  account_status = 'active',
  updated_at = now();

-- Reporting hierarchy.
update workforce.employees employee
set reporting_manager_id = manager.id,
    updated_at = now()
from workforce.employees manager
where employee.company_email = 'connect@itcyber.in'
  and manager.company_email = 'kautuk@itcyber.in';

update workforce.employees employee
set reporting_manager_id = manager.id,
    updated_at = now()
from workforce.employees manager
where employee.company_email = 'sales@itcyber.in'
  and manager.company_email = 'kautuk@itcyber.in';

update workforce.employees employee
set reporting_manager_id = manager.id,
    updated_at = now()
from workforce.employees manager
where employee.company_email = 'kautukade@itcyber.in'
  and manager.company_email = 'sales@itcyber.in';

update workforce.employees employee
set reporting_manager_id = manager.id,
    team_leader_id = leader.id,
    updated_at = now()
from workforce.employees manager,
     workforce.employees leader
where employee.company_email = 'uday@itcyber.in'
  and manager.company_email = 'sales@itcyber.in'
  and leader.company_email = 'kautukade@itcyber.in';

-- Department managers.
update workforce.departments department
set manager_employee_id = employee.id,
    updated_at = now()
from workforce.employees employee
where (department.code = 'MGT' and employee.company_email = 'kautuk@itcyber.in')
   or (department.code = 'HR'  and employee.company_email = 'connect@itcyber.in')
   or (department.code = 'SAL' and employee.company_email = 'sales@itcyber.in');

-- Sales team and memberships.
insert into workforce.teams (name, department_id, team_leader_id, is_active)
select
  'Sales Team A',
  d.id,
  leader.id,
  true
from workforce.departments d
join workforce.employees leader
  on leader.company_email = 'kautukade@itcyber.in'
where d.code = 'SAL'
on conflict (department_id, name) do update set
  team_leader_id = excluded.team_leader_id,
  is_active = true;

insert into workforce.team_members (team_id, employee_id)
select team.id, employee.id
from workforce.teams team
join workforce.departments department
  on department.id = team.department_id
cross join workforce.employees employee
where department.code = 'SAL'
  and team.name = 'Sales Team A'
  and employee.company_email in ('kautukade@itcyber.in', 'uday@itcyber.in')
on conflict (team_id, employee_id) do nothing;

commit;

-- Verification: all five rows should be returned.
select
  e.employee_id,
  e.full_name,
  e.company_email,
  e.auth_user_id,
  r.code as role,
  d.code as department,
  e.account_status
from workforce.employees e
join workforce.roles r on r.id = e.role_id
left join workforce.departments d on d.id = e.department_id
where e.company_email in (
  'connect@itcyber.in',
  'kautuk@itcyber.in',
  'kautukade@itcyber.in',
  'sales@itcyber.in',
  'uday@itcyber.in'
)
order by e.employee_id;
