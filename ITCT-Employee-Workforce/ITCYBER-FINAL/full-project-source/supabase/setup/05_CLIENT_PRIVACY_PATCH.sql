-- Client privacy hardening for ITCYBER Workforce OS
-- Apply after 20260803170000_initial_workforce_os.sql.

-- 1) Projects are assigned to a specific employee rather than exposed to an entire department.
alter table workforce.projects
  add column if not exists assigned_employee_id uuid references workforce.employees(id) on delete set null;

create index if not exists idx_projects_assigned_employee on workforce.projects(assigned_employee_id);

-- Backfill existing projects: prefer an existing project member, then project manager.
update workforce.projects p
set assigned_employee_id = coalesce(
  p.assigned_employee_id,
  (select pm.employee_id from workforce.project_members pm where pm.project_id = p.id order by pm.joined_at asc limit 1),
  p.project_manager_id
)
where p.assigned_employee_id is null;

drop policy if exists projects_select on workforce.projects;
drop policy if exists projects_manage on workforce.projects;

create policy projects_select on workforce.projects
for select to authenticated
using (
  app_private.is_hr_or_admin()
  or assigned_employee_id = app_private.current_employee_id()
  or project_manager_id = app_private.current_employee_id()
  or created_by = app_private.current_employee_id()
);

create policy projects_manage on workforce.projects
for all to authenticated
using (
  app_private.is_hr_or_admin()
  or project_manager_id = app_private.current_employee_id()
  or created_by = app_private.current_employee_id()
)
with check (
  app_private.is_hr_or_admin()
  or project_manager_id = app_private.current_employee_id()
  or created_by = app_private.current_employee_id()
);

-- Project membership is visible only to the member, project owner/manager, or HR/admin.
drop policy if exists project_members_select on workforce.project_members;
drop policy if exists project_members_manage on workforce.project_members;
create policy project_members_select on workforce.project_members
for select to authenticated
using (
  employee_id = app_private.current_employee_id()
  or app_private.is_hr_or_admin()
  or exists (
    select 1 from workforce.projects p
    where p.id = project_members.project_id
      and (p.project_manager_id = app_private.current_employee_id() or p.created_by = app_private.current_employee_id())
  )
);
create policy project_members_manage on workforce.project_members
for all to authenticated
using (
  app_private.is_hr_or_admin()
  or exists (
    select 1 from workforce.projects p
    where p.id = project_members.project_id
      and (p.project_manager_id = app_private.current_employee_id() or p.created_by = app_private.current_employee_id())
  )
)
with check (
  app_private.is_hr_or_admin()
  or exists (
    select 1 from workforce.projects p
    where p.id = project_members.project_id
      and (p.project_manager_id = app_private.current_employee_id() or p.created_by = app_private.current_employee_id())
  )
);


-- -----------------------------------------------------------------------------
-- GUARD (added 2026-08-08)
-- 06_SECURE_MESSAGING.sql replaces the private_messages policies below with a
-- stricter set. If 06 has already been applied, this file MUST NOT undo it.
-- Running 05 after 06 used to silently re-block junior employees from sending.
-- The block below is now skipped automatically when 06 is present.
-- -----------------------------------------------------------------------------
do $guard$
begin
  if to_regprocedure('workforce.send_private_message(uuid,text,text,uuid,text)') is not null then
    raise notice 'SKIPPING private_messages section: 06_SECURE_MESSAGING.sql is already applied. Its stricter policies are preserved.';
    return;
  end if;

  -- 2) Private direct messages. Recipient sees only their messages; HR/admin can audit all.
  create table if not exists workforce.private_messages (
    id uuid primary key default gen_random_uuid(),
    sender_employee_id uuid not null references workforce.employees(id) on delete restrict,
    sender_name text,
    recipient_employee_id uuid not null references workforce.employees(id) on delete restrict,
    recipient_name text,
    subject text not null,
    message text not null,
    is_read boolean not null default false,
    read_at timestamptz,
    created_at timestamptz not null default now()
  );

  create index if not exists idx_private_messages_recipient_created
    on workforce.private_messages(recipient_employee_id, created_at desc);
  create index if not exists idx_private_messages_sender_created
    on workforce.private_messages(sender_employee_id, created_at desc);

  alter table workforce.private_messages enable row level security;

  drop policy if exists private_messages_select on workforce.private_messages;
  drop policy if exists private_messages_insert on workforce.private_messages;
  drop policy if exists private_messages_update on workforce.private_messages;
  drop policy if exists private_messages_delete on workforce.private_messages;

  create policy private_messages_select on workforce.private_messages
  for select to authenticated
  using (
    recipient_employee_id = app_private.current_employee_id()
    or sender_employee_id = app_private.current_employee_id()
    or app_private.is_hr_or_admin()
    or app_private.has_permission('employees.manage')
  );

  create policy private_messages_insert on workforce.private_messages
  for insert to authenticated
  with check (
    sender_employee_id = app_private.current_employee_id()
    and (
      app_private.is_hr_or_admin()
      or app_private.has_permission('employees.manage')
    )
  );

  create policy private_messages_update on workforce.private_messages
  for update to authenticated
  using (recipient_employee_id = app_private.current_employee_id())
  with check (recipient_employee_id = app_private.current_employee_id());

  create policy private_messages_delete on workforce.private_messages
  for delete to authenticated
  using (app_private.is_super_admin());

  -- Limit employee-side UPDATE to read status fields only.
  revoke update on workforce.private_messages from authenticated;
  grant select, insert, delete on workforce.private_messages to authenticated;
  grant update (is_read, read_at) on workforce.private_messages to authenticated;


end $guard$;

-- 3) Ensure API access grants remain explicit and reload PostgREST schema cache.
grant usage on schema workforce to authenticated;
notify pgrst, 'reload schema';

-- Verification queries (run as postgres in SQL editor):
-- select id, employee_id, full_name, company_email, account_status from workforce.employees order by created_at desc;
-- select project_code, project_name, assigned_employee_id, project_manager_id from workforce.projects order by created_at desc;
-- select sender_name, recipient_name, subject, is_read, created_at from workforce.private_messages order by created_at desc;
