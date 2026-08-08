-- =============================================================================
-- ITCYBER Workforce OS — Admin-only attendance clocking
-- Run in the Supabase SQL Editor. Safe to run more than once.
--
-- WHAT THIS CHANGES
-- Employees can no longer clock themselves in or out. Only administrators can
-- record attendance, on behalf of an employee.
--
-- WHY IT NEEDS TO BE DONE IN SQL
-- Hiding the buttons in the browser would not be enough. The old policy was:
--
--   attendance_insert ... with check (
--     employee_id = app_private.current_employee_id()   <-- self-service
--     or app_private.is_hr_or_admin()
--     or app_private.has_permission('attendance.manage'))
--
-- Any employee could bypass a hidden button by POSTing to the REST API
-- directly. Removing the first clause is what actually enforces the rule.
--
-- WHO COUNTS AS AN ADMINISTRATOR HERE
--   - super_admin
--   - hr_admin
--   - anyone holding the 'attendance.manage' permission
-- To make it super_admin ONLY, see the note at the bottom of this file.
-- =============================================================================

set search_path = workforce, app_private, public;

-- ---------------------------------------------------------------------------
-- 1. Track who recorded each entry. Without this there is no accountability
--    for attendance that someone else entered on your behalf.
-- ---------------------------------------------------------------------------
alter table workforce.attendance_records
  add column if not exists marked_by_employee_id uuid references workforce.employees(id) on delete set null,
  add column if not exists marked_by_name text;

create index if not exists idx_attendance_marked_by
  on workforce.attendance_records(marked_by_employee_id);

-- ---------------------------------------------------------------------------
-- 2. Policies: remove employee self-service
-- ---------------------------------------------------------------------------
alter table workforce.attendance_records enable row level security;

drop policy if exists attendance_select on workforce.attendance_records;
drop policy if exists attendance_insert on workforce.attendance_records;
drop policy if exists attendance_update on workforce.attendance_records;
drop policy if exists attendance_delete on workforce.attendance_records;

-- Employees keep READ access to their own record. They can see their hours,
-- they just cannot create or alter them.
create policy attendance_select on workforce.attendance_records
for select to authenticated
using (app_private.can_manage_employee(employee_id));

create policy attendance_insert on workforce.attendance_records
for insert to authenticated
with check (
  app_private.is_hr_or_admin()
  or app_private.has_permission('attendance.manage')
);

create policy attendance_update on workforce.attendance_records
for update to authenticated
using (
  app_private.is_hr_or_admin()
  or app_private.has_permission('attendance.manage')
)
with check (
  app_private.is_hr_or_admin()
  or app_private.has_permission('attendance.manage')
);

create policy attendance_delete on workforce.attendance_records
for delete to authenticated
using (app_private.is_super_admin());

revoke all on workforce.attendance_records from authenticated;
grant select, insert, update on workforce.attendance_records to authenticated;

-- ---------------------------------------------------------------------------
-- 3. admin_clock_in / admin_clock_out
--    The server decides who the administrator is and stamps the record, so the
--    browser cannot claim someone else did it.
-- ---------------------------------------------------------------------------
create or replace function app_private.can_manage_attendance()
returns boolean
language sql
stable
security definer
set search_path = workforce, app_private, pg_temp
as $$
  select app_private.is_hr_or_admin() or app_private.has_permission('attendance.manage');
$$;

grant execute on function app_private.can_manage_attendance() to authenticated;

drop function if exists workforce.admin_clock_in(uuid, text, text, date);
create or replace function workforce.admin_clock_in(
  p_employee_id uuid,
  p_work_mode   text default null,
  p_note        text default null,
  p_date        date default null
)
returns workforce.attendance_records
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
declare
  v_admin   uuid := app_private.current_employee_id();
  v_name    text;
  v_target  workforce.employees;
  v_date    date := coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date);
  v_mode    text;
  v_row     workforce.attendance_records;
begin
  if v_admin is null then
    raise exception 'No employee profile is linked to this login.' using errcode = '42501';
  end if;
  if not app_private.can_manage_attendance() then
    raise exception 'Only administrators can record attendance.' using errcode = '42501';
  end if;

  select * into v_target from workforce.employees where id = p_employee_id;
  if v_target.id is null then
    raise exception 'Employee not found.' using errcode = '23503';
  end if;
  if v_target.account_status not in ('active','on_leave') then
    raise exception '% is not an active employee.', v_target.full_name using errcode = '22023';
  end if;

  if exists (
    select 1 from workforce.attendance_records
    where employee_id = p_employee_id and attendance_date = v_date and clock_in_at is not null
  ) then
    raise exception '% is already clocked in for %.', v_target.full_name, v_date using errcode = '23505';
  end if;

  v_mode := coalesce(
    nullif(btrim(coalesce(p_work_mode, '')), ''),
    nullif(v_target.work_mode, ''),
    'Office'
  );
  if v_mode not in ('Office','Work From Home','Hybrid','Client Location','Field Work') then
    v_mode := 'Office';
  end if;

  select full_name into v_name from workforce.employees where id = v_admin;

  insert into workforce.attendance_records (
    employee_id, attendance_date, clock_in_at, status, work_mode,
    clock_in_note, approval_status, marked_by_employee_id, marked_by_name,
    created_at, updated_at
  ) values (
    p_employee_id, v_date, now(), 'Present', v_mode,
    nullif(btrim(coalesce(p_note, '')), ''), 'auto_approved', v_admin, v_name,
    now(), now()
  )
  on conflict (employee_id, attendance_date) do update
    set clock_in_at = excluded.clock_in_at,
        status = excluded.status,
        work_mode = excluded.work_mode,
        clock_in_note = excluded.clock_in_note,
        marked_by_employee_id = excluded.marked_by_employee_id,
        marked_by_name = excluded.marked_by_name,
        updated_at = now()
  returning * into v_row;

  begin
    insert into workforce.audit_logs (
      actor_user_id, actor_employee_id, actor, action, entity_type, entity_id, new_value
    ) values (
      auth.uid(), v_admin, v_name, 'attendance.clock_in_by_admin',
      'attendance', v_row.id,
      jsonb_build_object('employee', v_target.full_name, 'date', v_date, 'work_mode', v_mode)
    );
  exception when others then null;
  end;

  return v_row;
end;
$$;

grant execute on function workforce.admin_clock_in(uuid, text, text, date) to authenticated;


drop function if exists workforce.admin_clock_out(uuid, text, integer, date);
create or replace function workforce.admin_clock_out(
  p_employee_id   uuid,
  p_note          text default null,
  p_break_minutes integer default null,
  p_date          date default null
)
returns workforce.attendance_records
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
declare
  v_admin  uuid := app_private.current_employee_id();
  v_name   text;
  v_date   date := coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date);
  v_rec    workforce.attendance_records;
  v_target text;
  v_total  integer;
  v_break  integer;
  v_net    integer;
  v_row    workforce.attendance_records;
begin
  if v_admin is null then
    raise exception 'No employee profile is linked to this login.' using errcode = '42501';
  end if;
  if not app_private.can_manage_attendance() then
    raise exception 'Only administrators can record attendance.' using errcode = '42501';
  end if;

  select * into v_rec from workforce.attendance_records
  where employee_id = p_employee_id and attendance_date = v_date;

  if v_rec.id is null or v_rec.clock_in_at is null then
    raise exception 'There is no clock-in for this employee on %.', v_date using errcode = 'P0002';
  end if;
  if v_rec.clock_out_at is not null then
    raise exception 'This employee was already clocked out at %.',
      to_char(v_rec.clock_out_at at time zone 'Asia/Kolkata', 'HH12:MI AM') using errcode = '23505';
  end if;

  v_break := greatest(0, coalesce(p_break_minutes, v_rec.break_minutes, 0));
  v_total := greatest(0, (extract(epoch from (now() - v_rec.clock_in_at)) / 60)::integer);
  v_net   := greatest(0, v_total - v_break);

  select full_name into v_target from workforce.employees where id = p_employee_id;
  select full_name into v_name   from workforce.employees where id = v_admin;

  update workforce.attendance_records set
    clock_out_at = now(),
    break_minutes = v_break,
    total_minutes = v_total,
    net_minutes = v_net,
    overtime_minutes = greatest(0, v_net - 480),
    clock_out_note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), clock_out_note),
    marked_by_employee_id = v_admin,
    marked_by_name = v_name,
    updated_at = now()
  where id = v_rec.id
  returning * into v_row;

  begin
    insert into workforce.audit_logs (
      actor_user_id, actor_employee_id, actor, action, entity_type, entity_id, new_value
    ) values (
      auth.uid(), v_admin, v_name, 'attendance.clock_out_by_admin',
      'attendance', v_row.id,
      jsonb_build_object('employee', v_target, 'date', v_date, 'net_minutes', v_net)
    );
  exception when others then null;
  end;

  return v_row;
end;
$$;

grant execute on function workforce.admin_clock_out(uuid, text, integer, date) to authenticated;


-- ---------------------------------------------------------------------------
-- 4. Today's roster for the admin console: every active employee with their
--    current clock state, in one call.
-- ---------------------------------------------------------------------------
drop function if exists workforce.attendance_roster(date);
create or replace function workforce.attendance_roster(p_date date default null)
returns table (
  employee_id uuid,
  employee_code text,
  full_name text,
  department_name text,
  designation_title text,
  work_mode text,
  record_id uuid,
  clock_in_at timestamptz,
  clock_out_at timestamptz,
  net_minutes integer,
  status text,
  marked_by_name text
)
language sql
stable
security definer
set search_path = workforce, app_private, pg_temp
as $$
  select
    e.id,
    e.employee_id,
    e.full_name,
    coalesce(d.name, 'Unassigned'),
    coalesce(des.title, 'Employee'),
    e.work_mode,
    a.id,
    a.clock_in_at,
    a.clock_out_at,
    a.net_minutes,
    coalesce(a.status, 'Not started'),
    a.marked_by_name
  from workforce.employees e
  left join workforce.departments d on d.id = e.department_id
  left join workforce.designations des on des.id = e.designation_id
  left join workforce.attendance_records a
    on a.employee_id = e.id
   and a.attendance_date = coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date)
  where e.account_status in ('active','on_leave')
    and app_private.can_manage_attendance()
  order by e.full_name;
$$;

grant execute on function workforce.attendance_roster(date) to authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------------
select
  case
    when (select count(*) from pg_policies
          where schemaname = 'workforce' and tablename = 'attendance_records'
            and cmd = 'INSERT'
            and with_check ilike '%current_employee_id%') > 0
      then '❌ NOT APPLIED — employees can still clock themselves in. Re-run this file.'
    when to_regprocedure('workforce.admin_clock_in(uuid,text,text,date)') is null
      then '❌ NOT APPLIED — admin_clock_in function is missing. Re-run this file.'
    else '✅ READY — only administrators can clock employees in and out.'
  end as verdict;

-- =============================================================================
-- TO RESTRICT THIS TO super_admin ONLY
-- Replace the two policies and the helper with:
--
--   create or replace function app_private.can_manage_attendance()
--   returns boolean language sql stable security definer
--   set search_path = workforce, app_private, pg_temp
--   as $$ select app_private.is_super_admin(); $$;
--
--   drop policy if exists attendance_insert on workforce.attendance_records;
--   create policy attendance_insert on workforce.attendance_records
--   for insert to authenticated with check (app_private.is_super_admin());
--
--   drop policy if exists attendance_update on workforce.attendance_records;
--   create policy attendance_update on workforce.attendance_records
--   for update to authenticated
--   using (app_private.is_super_admin()) with check (app_private.is_super_admin());
--
-- HR would then be unable to record attendance, which in most companies is
-- not what you want — HR usually runs attendance day to day.
-- =============================================================================
