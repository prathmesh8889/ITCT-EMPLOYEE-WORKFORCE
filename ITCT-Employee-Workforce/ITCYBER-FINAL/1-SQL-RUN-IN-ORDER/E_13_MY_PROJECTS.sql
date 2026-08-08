-- =============================================================================
-- ITCYBER Workforce OS — "My Projects" for employees
-- Run in the Supabase SQL Editor. Safe to run more than once.
--
-- WHAT THIS ADDS
-- Employees get a page listing every project an admin or manager assigned to
-- them, with the full brief and the dates that matter:
--
--   * planned dates  - start_date and target_delivery_date, set by the manager
--   * actual dates   - when the EMPLOYEE actually began and finished the work
--
-- The second pair is new. Until now there was no record of when a person
-- actually picked a project up or put it down, only the manager's plan.
--
-- Employees can mark their own start and finish. They cannot change the brief,
-- the deadline, the client, or which project belongs to them.
-- =============================================================================

set search_path = workforce, app_private, public;

-- ---------------------------------------------------------------------------
-- 1. Columns for the employee's own work timeline
-- ---------------------------------------------------------------------------
alter table workforce.projects
  add column if not exists employee_started_at   timestamptz,
  add column if not exists employee_completed_at timestamptz,
  add column if not exists employee_note         text;

create index if not exists idx_projects_employee_started
  on workforce.projects(assigned_employee_id, employee_started_at);


-- ---------------------------------------------------------------------------
-- 2. my_projects() — everything the employee page needs, in one call.
--    Returns only projects assigned to the caller.
-- ---------------------------------------------------------------------------
drop function if exists workforce.my_projects();
create or replace function workforce.my_projects()
returns table (
  id uuid,
  project_code text,
  project_name text,
  client_name text,
  description text,
  scope text,
  status text,
  priority text,
  department_name text,
  assigned_by_name text,
  start_date date,
  target_delivery_date date,
  actual_completion_date date,
  employee_started_at timestamptz,
  employee_completed_at timestamptz,
  employee_note text,
  demo_link text,
  production_link text,
  git_repository text,
  days_planned integer,
  days_remaining integer,
  days_worked integer,
  is_overdue boolean,
  created_at timestamptz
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
    p.description,
    p.scope,
    p.status,
    p.priority,
    coalesce(p.department_name, 'Unassigned'),
    coalesce(p.project_manager_name, mgr.full_name, 'Administrator') as assigned_by_name,
    p.start_date,
    p.target_delivery_date,
    p.actual_completion_date,
    p.employee_started_at,
    p.employee_completed_at,
    p.employee_note,
    p.demo_link,
    p.production_link,
    p.git_repository,
    case when p.start_date is not null and p.target_delivery_date is not null
         then (p.target_delivery_date - p.start_date) end as days_planned,
    case when p.target_delivery_date is not null and p.employee_completed_at is null
         then (p.target_delivery_date - current_date) end as days_remaining,
    case
      when p.employee_started_at is not null and p.employee_completed_at is not null
        then greatest(0, (p.employee_completed_at::date - p.employee_started_at::date))
      when p.employee_started_at is not null
        then greatest(0, (current_date - p.employee_started_at::date))
    end as days_worked,
    (p.target_delivery_date is not null
      and p.target_delivery_date < current_date
      and p.employee_completed_at is null
      and p.status not in ('Completed','Cancelled')) as is_overdue,
    p.created_at
  from workforce.projects p
  left join workforce.employees mgr on mgr.id = p.project_manager_id
  where p.assigned_employee_id = app_private.current_employee_id()
    and app_private.is_active_employee()
  order by
    case when p.employee_completed_at is null then 0 else 1 end,
    case p.priority when 'Urgent' then 1 when 'High' then 2 when 'Medium' then 3 else 4 end,
    p.target_delivery_date nulls last;
$$;

grant execute on function workforce.my_projects() to authenticated;


-- ---------------------------------------------------------------------------
-- 3. The employee marks their own start and finish.
--    SECURITY DEFINER, but every function re-checks that the project is
--    actually assigned to the caller, so it cannot be used on someone else's.
-- ---------------------------------------------------------------------------
drop function if exists workforce.mark_project_started(uuid);
create or replace function workforce.mark_project_started(p_project_id uuid)
returns workforce.projects
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
declare
  v_me  uuid := app_private.current_employee_id();
  v_row workforce.projects;
begin
  if v_me is null then
    raise exception 'No employee profile is linked to this login.' using errcode = '42501';
  end if;

  select * into v_row from workforce.projects where id = p_project_id;
  if v_row.id is null then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  if v_row.assigned_employee_id is distinct from v_me then
    raise exception 'This project is not assigned to you.' using errcode = '42501';
  end if;
  if v_row.employee_started_at is not null then
    raise exception 'You already started this project on %.',
      to_char(v_row.employee_started_at at time zone 'Asia/Kolkata', 'DD Mon YYYY') using errcode = '23505';
  end if;

  update workforce.projects
  set employee_started_at = now(),
      status = case when status = 'Planning' then 'Development' else status end,
      updated_at = now()
  where id = p_project_id
  returning * into v_row;

  begin
    insert into workforce.notifications (employee_id, type, title, message, link, metadata, is_read)
    select v_row.project_manager_id, 'project_started',
           (select full_name from workforce.employees where id = v_me) || ' started a project',
           v_row.project_name, '/projects',
           jsonb_build_object('project_id', v_row.id), false
    where v_row.project_manager_id is not null and v_row.project_manager_id <> v_me;
  exception when others then null;
  end;

  return v_row;
end;
$$;

grant execute on function workforce.mark_project_started(uuid) to authenticated;


drop function if exists workforce.mark_project_completed(uuid, text);
create or replace function workforce.mark_project_completed(
  p_project_id uuid,
  p_note text default null
)
returns workforce.projects
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
declare
  v_me  uuid := app_private.current_employee_id();
  v_row workforce.projects;
begin
  if v_me is null then
    raise exception 'No employee profile is linked to this login.' using errcode = '42501';
  end if;

  select * into v_row from workforce.projects where id = p_project_id;
  if v_row.id is null then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  if v_row.assigned_employee_id is distinct from v_me then
    raise exception 'This project is not assigned to you.' using errcode = '42501';
  end if;
  if v_row.employee_started_at is null then
    raise exception 'Mark the project as started before completing it.' using errcode = '22023';
  end if;
  if v_row.employee_completed_at is not null then
    raise exception 'You already submitted this project on %.',
      to_char(v_row.employee_completed_at at time zone 'Asia/Kolkata', 'DD Mon YYYY') using errcode = '23505';
  end if;

  -- The employee reports finishing. The manager still owns the final status,
  -- so this moves the project to review rather than straight to Completed.
  update workforce.projects
  set employee_completed_at = now(),
      employee_note = nullif(btrim(coalesce(p_note, '')), ''),
      status = case when status in ('Completed','Cancelled') then status else 'Internal Testing' end,
      updated_at = now()
  where id = p_project_id
  returning * into v_row;

  begin
    insert into workforce.notifications (employee_id, type, title, message, link, metadata, is_read)
    select v_row.project_manager_id, 'project_submitted',
           (select full_name from workforce.employees where id = v_me) || ' submitted a project for review',
           v_row.project_name, '/projects',
           jsonb_build_object('project_id', v_row.id), false
    where v_row.project_manager_id is not null and v_row.project_manager_id <> v_me;
  exception when others then null;
  end;

  return v_row;
end;
$$;

grant execute on function workforce.mark_project_completed(uuid, text) to authenticated;

notify pgrst, 'reload schema';


-- ---------------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------------
select
  case
    when to_regprocedure('workforce.my_projects()') is null
      then '❌ NOT APPLIED — my_projects is missing. Re-run this file.'
    when to_regprocedure('workforce.mark_project_started(uuid)') is null
      then '❌ NOT APPLIED — mark_project_started is missing. Re-run this file.'
    when not exists (select 1 from information_schema.columns
                     where table_schema='workforce' and table_name='projects'
                       and column_name='employee_started_at')
      then '❌ NOT APPLIED — the timeline columns are missing. Re-run this file.'
    else '✅ READY — employees can now see and track the projects assigned to them.'
  end as verdict;

-- Useful check: who has what?
-- select p.project_name, e.full_name as assigned_to, p.status,
--        p.start_date, p.target_delivery_date,
--        p.employee_started_at, p.employee_completed_at
-- from workforce.projects p
-- left join workforce.employees e on e.id = p.assigned_employee_id
-- order by p.created_at desc;
