-- =============================================================================
-- ITCYBER Workforce OS — Employee work history & experience summary
-- Run in the Supabase SQL Editor, after 13_MY_PROJECTS.sql.
-- Safe to run more than once.
--
-- WHAT THIS IS FOR
-- When HR writes an experience certificate for someone leaving, they need to
-- state what the person actually did: which projects, for which clients, over
-- what period, and how many were delivered. That information existed only as
-- scattered project rows with no way to pull a person's record together.
--
-- This adds two functions:
--   employee_work_history(id)        every project that person worked on
--   employee_experience_summary(id)  the totals a certificate needs
--
-- WHO CAN SEE WHOSE RECORD
--   * an employee can always read their own
--   * HR, super_admin, and anyone with 'employees.manage' can read anyone's
--   * everyone else gets nothing, including for their own teammates
-- =============================================================================

set search_path = workforce, app_private, public;

-- ---------------------------------------------------------------------------
-- 1. Access rule, kept in one place so both functions agree
-- ---------------------------------------------------------------------------
create or replace function app_private.can_view_work_history(p_employee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = workforce, app_private, pg_temp
as $$
  select
    p_employee_id = app_private.current_employee_id()
    or app_private.is_hr_or_admin()
    or app_private.has_permission('employees.manage');
$$;

grant execute on function app_private.can_view_work_history(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 2. employee_work_history — the project-by-project record
--    Pass null to get your own.
-- ---------------------------------------------------------------------------
drop function if exists workforce.employee_work_history(uuid);
create or replace function workforce.employee_work_history(p_employee_id uuid default null)
returns table (
  project_id uuid,
  project_code text,
  project_name text,
  client_name text,
  department_name text,
  description text,
  scope text,
  status text,
  priority text,
  assigned_by_name text,
  assigned_on date,
  planned_start date,
  target_delivery date,
  started_on timestamptz,
  submitted_on timestamptz,
  manager_closed_on date,
  days_worked integer,
  was_delivered_on_time boolean,
  employee_note text
)
language sql
stable
security definer
set search_path = workforce, app_private, pg_temp
as $$
  select
    p.id,
    p.project_code,
    p.project_name,
    p.client_name,
    coalesce(p.department_name, 'Unassigned'),
    p.description,
    p.scope,
    p.status,
    p.priority,
    coalesce(p.project_manager_name, mgr.full_name, 'Administrator'),
    p.created_at::date,
    p.start_date,
    p.target_delivery_date,
    p.employee_started_at,
    p.employee_completed_at,
    p.actual_completion_date,
    case
      when p.employee_started_at is not null and p.employee_completed_at is not null
        then greatest(0, (p.employee_completed_at::date - p.employee_started_at::date))
      when p.employee_started_at is not null
        then greatest(0, (current_date - p.employee_started_at::date))
    end,
    case
      when p.employee_completed_at is null or p.target_delivery_date is null then null
      else p.employee_completed_at::date <= p.target_delivery_date
    end,
    p.employee_note
  from workforce.projects p
  left join workforce.employees mgr on mgr.id = p.project_manager_id
  where p.assigned_employee_id = coalesce(p_employee_id, app_private.current_employee_id())
    and app_private.can_view_work_history(coalesce(p_employee_id, app_private.current_employee_id()))
  order by coalesce(p.employee_started_at::date, p.start_date, p.created_at::date) desc;
$$;

grant execute on function workforce.employee_work_history(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 3. employee_experience_summary — one row, everything a certificate needs
-- ---------------------------------------------------------------------------
drop function if exists workforce.employee_experience_summary(uuid);
create or replace function workforce.employee_experience_summary(p_employee_id uuid default null)
returns table (
  employee_id uuid,
  employee_code text,
  full_name text,
  company_email text,
  designation_title text,
  department_name text,
  employment_type text,
  work_location text,
  account_status text,
  joining_date date,
  last_working_date date,
  tenure_months integer,
  tenure_text text,
  total_projects integer,
  delivered_projects integer,
  ongoing_projects integer,
  total_days_worked integer,
  distinct_clients integer,
  client_list text,
  on_time_deliveries integer,
  first_project_on date,
  latest_activity_on date,
  skills jsonb
)
language sql
stable
security definer
set search_path = workforce, app_private, pg_temp
as $$
  with target as (
    select coalesce(p_employee_id, app_private.current_employee_id()) as eid
  ),
  proj as (
    select p.*,
      case
        when p.employee_started_at is not null and p.employee_completed_at is not null
          then greatest(0, (p.employee_completed_at::date - p.employee_started_at::date))
        when p.employee_started_at is not null
          then greatest(0, (current_date - p.employee_started_at::date))
        else 0
      end as worked_days
    from workforce.projects p, target t
    where p.assigned_employee_id = t.eid
  )
  select
    e.id,
    e.employee_id,
    e.full_name,
    e.company_email,
    coalesce(d.title, 'Employee'),
    coalesce(dep.name, 'Unassigned'),
    e.employment_type,
    e.work_location,
    e.account_status,
    e.joining_date,
    (select max(o.last_working_date) from workforce.offboarding_checklists o where o.employee_id = e.id),
    case when e.joining_date is not null then
      (extract(year  from age(coalesce(
         (select max(o.last_working_date) from workforce.offboarding_checklists o where o.employee_id = e.id),
         current_date), e.joining_date)) * 12
     + extract(month from age(coalesce(
         (select max(o.last_working_date) from workforce.offboarding_checklists o where o.employee_id = e.id),
         current_date), e.joining_date)))::integer
    end,
    case when e.joining_date is null then 'Joining date not recorded'
    else
      trim(both ' ' from
        case when extract(year from age(current_date, e.joining_date)) > 0
             then extract(year from age(current_date, e.joining_date))::text || ' year' ||
                  case when extract(year from age(current_date, e.joining_date)) > 1 then 's' else '' end || ' '
             else '' end
        ||
        case when extract(month from age(current_date, e.joining_date)) > 0
             then extract(month from age(current_date, e.joining_date))::text || ' month' ||
                  case when extract(month from age(current_date, e.joining_date)) > 1 then 's' else '' end
             else '' end)
    end,
    (select count(*)::integer from proj),
    (select count(*)::integer from proj where employee_completed_at is not null
                                            or status in ('Completed','Client Review')),
    (select count(*)::integer from proj where employee_completed_at is null
                                            and status not in ('Completed','Cancelled')),
    (select coalesce(sum(worked_days), 0)::integer from proj),
    (select count(distinct client_name)::integer from proj where client_name is not null),
    (select string_agg(distinct client_name, ', ' order by client_name) from proj where client_name is not null),
    (select count(*)::integer from proj
      where employee_completed_at is not null and target_delivery_date is not null
        and employee_completed_at::date <= target_delivery_date),
    (select min(coalesce(employee_started_at::date, start_date, created_at::date)) from proj),
    (select max(coalesce(employee_completed_at::date, employee_started_at::date, start_date)) from proj),
    e.skills
  from workforce.employees e
  left join workforce.designations d on d.id = e.designation_id
  left join workforce.departments dep on dep.id = e.department_id
  cross join target t
  where e.id = t.eid
    and app_private.can_view_work_history(t.eid);
$$;

grant execute on function workforce.employee_experience_summary(uuid) to authenticated;

notify pgrst, 'reload schema';


-- ---------------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------------
select
  case
    when to_regprocedure('workforce.employee_work_history(uuid)') is null
      then '❌ NOT APPLIED — employee_work_history is missing. Re-run this file.'
    when to_regprocedure('workforce.employee_experience_summary(uuid)') is null
      then '❌ NOT APPLIED — employee_experience_summary is missing. Re-run this file.'
    else '✅ READY — work history appears on employee profiles, and HR can generate an experience certificate.'
  end as verdict;

-- Try it as yourself:
--   select * from workforce.employee_experience_summary();
--   select * from workforce.employee_work_history();
--
-- As HR, for a specific person:
--   select * from workforce.employee_experience_summary('<employee uuid>');
