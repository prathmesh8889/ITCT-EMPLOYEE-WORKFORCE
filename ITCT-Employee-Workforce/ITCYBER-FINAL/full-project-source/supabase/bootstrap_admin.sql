-- ONE-TIME BOOTSTRAP
-- 1) Create the first Auth user in Supabase Dashboard > Authentication > Users.
-- 2) Replace the email below if required.
-- 3) Run this file after migration + seed.

with selected_user as (
  select id, email from auth.users where email = 'kautuk@itcyber.in' limit 1
)
insert into workforce.employees (
  auth_user_id, employee_id, full_name, company_email, joining_date,
  department_id, designation_id, role_id, shift_id, employment_type,
  work_location, work_mode, account_status, skills
)
select
  u.id,
  'ITC-ADM-001',
  'Kautuk Ade',
  u.email,
  current_date,
  (select id from workforce.departments where code = 'MGT'),
  (select id from workforce.designations where title = 'Managing Director' limit 1),
  (select id from workforce.roles where code = 'super_admin'),
  (select id from workforce.shifts where name = 'General Shift'),
  'Full Time',
  'Yavatmal',
  'Hybrid',
  'active',
  '["Operations","AI Automation","Web Development"]'::jsonb
from selected_user u
on conflict (company_email) do update set
  auth_user_id = excluded.auth_user_id,
  role_id = excluded.role_id,
  account_status = 'active';
