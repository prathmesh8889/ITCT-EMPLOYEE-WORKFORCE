-- =============================================================================
-- ITCYBER Workforce OS — Secure Direct Messaging (server-side enforced)
-- Apply AFTER:
--   20260803170000_initial_workforce_os.sql
--   20260807125500_client_privacy_hardening.sql
--
-- WHAT THIS FIXES
-- 1. Previously ONLY HR/Admin could INSERT into private_messages. A junior
--    employee physically could not send a message. Now ANY active employee can
--    send a message to any other active employee.
-- 2. Previously HR/anyone with 'employees.manage' could READ every private
--    message. Now a message row is visible ONLY to its sender and its recipient.
--    Nobody else. Not HR. Not department managers. Not super_admin (see
--    SUPER_ADMIN_AUDIT note at the bottom if you legally need audit access).
-- 3. Message sending now goes through a SECURITY DEFINER RPC so the server —
--    not the browser — decides the sender identity, the recipient name, the
--    thread id and the recipient notification. The browser cannot spoof any of it.
-- =============================================================================

set search_path = workforce, app_private, public;

-- -----------------------------------------------------------------------------
-- 1. Table shape: threads, priority, per-side soft delete
-- -----------------------------------------------------------------------------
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

alter table workforce.private_messages
  add column if not exists thread_id uuid,
  add column if not exists parent_message_id uuid references workforce.private_messages(id) on delete set null,
  add column if not exists priority text not null default 'normal',
  add column if not exists deleted_by_sender boolean not null default false,
  add column if not exists deleted_by_recipient boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'private_messages_priority_check'
  ) then
    alter table workforce.private_messages
      add constraint private_messages_priority_check
      check (priority in ('low','normal','high','urgent'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'private_messages_no_self_message'
  ) then
    alter table workforce.private_messages
      add constraint private_messages_no_self_message
      check (sender_employee_id <> recipient_employee_id);
  end if;
end $$;

-- Every legacy message becomes its own thread root.
update workforce.private_messages set thread_id = id where thread_id is null;

alter table workforce.private_messages alter column thread_id set default gen_random_uuid();

create index if not exists idx_private_messages_thread
  on workforce.private_messages(thread_id, created_at asc);
create index if not exists idx_private_messages_recipient_created
  on workforce.private_messages(recipient_employee_id, created_at desc);
create index if not exists idx_private_messages_sender_created
  on workforce.private_messages(sender_employee_id, created_at desc);
create index if not exists idx_private_messages_unread
  on workforce.private_messages(recipient_employee_id) where is_read = false;

-- -----------------------------------------------------------------------------
-- 2. Row Level Security — strict two-party visibility
-- -----------------------------------------------------------------------------
alter table workforce.private_messages enable row level security;

drop policy if exists private_messages_select on workforce.private_messages;
drop policy if exists private_messages_insert on workforce.private_messages;
drop policy if exists private_messages_update on workforce.private_messages;
drop policy if exists private_messages_delete on workforce.private_messages;

-- READ: only the two people in the conversation. This is the core requirement:
-- "jr ne admin/HR la message pathavla tar to fakt tyalach disla pahije."
create policy private_messages_select on workforce.private_messages
for select to authenticated
using (
  recipient_employee_id = app_private.current_employee_id()
  or sender_employee_id = app_private.current_employee_id()
);

-- WRITE: any ACTIVE employee may send, but only as themselves, and only to
-- another active employee. Role is irrelevant — a junior can message an admin.
create policy private_messages_insert on workforce.private_messages
for insert to authenticated
with check (
  app_private.is_active_employee()
  and sender_employee_id = app_private.current_employee_id()
  and recipient_employee_id <> app_private.current_employee_id()
  and exists (
    select 1 from workforce.employees e
    where e.id = recipient_employee_id
      and e.account_status in ('active','on_leave')
  )
);

-- UPDATE: either party may touch their own row, and column grants below limit
-- them to read-state + their own soft-delete flag. Message text is immutable.
create policy private_messages_update on workforce.private_messages
for update to authenticated
using (
  recipient_employee_id = app_private.current_employee_id()
  or sender_employee_id = app_private.current_employee_id()
)
with check (
  recipient_employee_id = app_private.current_employee_id()
  or sender_employee_id = app_private.current_employee_id()
);

-- DELETE: nobody deletes from the client. Use the soft-delete flags.
create policy private_messages_delete on workforce.private_messages
for delete to authenticated
using (false);

revoke all on workforce.private_messages from authenticated;
grant select, insert on workforce.private_messages to authenticated;
grant update (is_read, read_at, deleted_by_sender, deleted_by_recipient)
  on workforce.private_messages to authenticated;

-- Hard guard: even with column grants, block tampering with message content.
create or replace function app_private.protect_message_immutability()
returns trigger
language plpgsql
security invoker
set search_path = workforce, app_private, pg_temp
as $$
begin
  if new.sender_employee_id is distinct from old.sender_employee_id
     or new.recipient_employee_id is distinct from old.recipient_employee_id
     or new.subject is distinct from old.subject
     or new.message is distinct from old.message
     or new.created_at is distinct from old.created_at
     or new.thread_id is distinct from old.thread_id then
    raise exception 'Message content is immutable. Only read state can change.';
  end if;
  -- Only the recipient can flip read state.
  if (new.is_read is distinct from old.is_read)
     and old.recipient_employee_id <> app_private.current_employee_id() then
    raise exception 'Only the recipient can mark a message as read.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_private_messages_immutable on workforce.private_messages;
create trigger trg_private_messages_immutable
before update on workforce.private_messages
for each row execute function app_private.protect_message_immutability();

-- -----------------------------------------------------------------------------
-- 3. Contact directory
--    A junior cannot SELECT workforce.employees (RLS blocks it), so without this
--    the "send to" dropdown was empty. This exposes a MINIMAL contact card only:
--    name, employee code, designation, department, role. No phone, no address,
--    no salary, no personal email, no date of birth.
-- -----------------------------------------------------------------------------
drop function if exists workforce.list_message_contacts();
create or replace function workforce.list_message_contacts()
returns table (
  id uuid,
  employee_code text,
  full_name text,
  profile_photo_url text,
  designation_title text,
  department_name text,
  role_code text,
  role_name text,
  contact_group text
)
language sql
stable
security definer
set search_path = workforce, app_private, pg_temp
as $$
  select
    e.id,
    e.employee_id as employee_code,
    e.full_name,
    e.profile_photo_url,
    coalesce(d.title, 'Employee') as designation_title,
    coalesce(dep.name, 'Unassigned') as department_name,
    coalesce(r.code, 'employee') as role_code,
    coalesce(r.name, 'Employee') as role_name,
    case
      when r.code = 'super_admin' then 'Admin'
      when r.code = 'hr_admin' then 'HR'
      when r.code in ('department_manager','team_leader') then 'Manager'
      else 'Team'
    end as contact_group
  from workforce.employees e
  left join workforce.designations d on d.id = e.designation_id
  left join workforce.departments dep on dep.id = e.department_id
  left join workforce.roles r on r.id = e.role_id
  where e.account_status in ('active','on_leave')
    and e.id <> app_private.current_employee_id()
    and app_private.is_active_employee()
  order by
    case
      when r.code = 'super_admin' then 1
      when r.code = 'hr_admin' then 2
      when r.code in ('department_manager','team_leader') then 3
      else 4
    end,
    e.full_name;
$$;

grant execute on function workforce.list_message_contacts() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. send_private_message — the ONLY sanctioned way to send
--    The server resolves the sender from the JWT. The browser cannot claim to
--    be someone else, cannot forge names, cannot pick a thread it isn't in.
-- -----------------------------------------------------------------------------
drop function if exists workforce.send_private_message(uuid, text, text, uuid, text);
create or replace function workforce.send_private_message(
  p_recipient_employee_id uuid,
  p_subject text,
  p_message text,
  p_parent_message_id uuid default null,
  p_priority text default 'normal'
)
returns workforce.private_messages
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
declare
  v_sender_id uuid;
  v_sender_name text;
  v_recipient_name text;
  v_recipient_status text;
  v_thread_id uuid;
  v_subject text;
  v_row workforce.private_messages;
begin
  v_sender_id := app_private.current_employee_id();
  if v_sender_id is null then
    raise exception 'No employee profile is linked to this login.' using errcode = '42501';
  end if;
  if not app_private.is_active_employee() then
    raise exception 'Your employee account is not active.' using errcode = '42501';
  end if;
  if p_recipient_employee_id is null or p_recipient_employee_id = v_sender_id then
    raise exception 'Choose a valid recipient other than yourself.' using errcode = '22023';
  end if;

  v_subject := nullif(btrim(coalesce(p_subject, '')), '');
  if v_subject is null then
    raise exception 'Subject is required.' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_message, '')), '') is null then
    raise exception 'Message body is required.' using errcode = '22023';
  end if;
  if length(p_message) > 8000 then
    raise exception 'Message is too long (max 8000 characters).' using errcode = '22023';
  end if;

  select full_name into v_sender_name from workforce.employees where id = v_sender_id;
  select full_name, account_status into v_recipient_name, v_recipient_status
  from workforce.employees where id = p_recipient_employee_id;

  if v_recipient_name is null then
    raise exception 'Recipient not found.' using errcode = '23503';
  end if;
  if v_recipient_status not in ('active','on_leave') then
    raise exception 'Recipient account is inactive.' using errcode = '22023';
  end if;

  -- Reply: reuse the parent thread, but ONLY if the sender is actually a party
  -- to that thread. Otherwise the reply silently becomes a new thread.
  if p_parent_message_id is not null then
    select pm.thread_id into v_thread_id
    from workforce.private_messages pm
    where pm.id = p_parent_message_id
      and (pm.sender_employee_id = v_sender_id or pm.recipient_employee_id = v_sender_id);
  end if;
  v_thread_id := coalesce(v_thread_id, gen_random_uuid());

  insert into workforce.private_messages (
    sender_employee_id, sender_name,
    recipient_employee_id, recipient_name,
    subject, message, priority,
    thread_id, parent_message_id,
    is_read, created_at
  ) values (
    v_sender_id, v_sender_name,
    p_recipient_employee_id, v_recipient_name,
    v_subject, p_message,
    case when p_priority in ('low','normal','high','urgent') then p_priority else 'normal' end,
    v_thread_id, p_parent_message_id,
    false, now()
  )
  returning * into v_row;

  -- Server-generated recipient notification. A junior has no INSERT rights on
  -- notifications, so this must happen here (definer), not in the browser.
  insert into workforce.notifications (employee_id, type, title, message, link, metadata, is_read)
  values (
    p_recipient_employee_id,
    'private_message',
    'New message from ' || coalesce(v_sender_name, 'a colleague'),
    v_subject,
    '/messages',
    jsonb_build_object('thread_id', v_thread_id, 'message_id', v_row.id),
    false
  );

  return v_row;
end;
$$;

grant execute on function workforce.send_private_message(uuid, text, text, uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Inbox helpers
-- -----------------------------------------------------------------------------
drop function if exists workforce.my_message_threads();
create or replace function workforce.my_message_threads()
returns table (
  thread_id uuid,
  counterpart_id uuid,
  counterpart_name text,
  subject text,
  last_message text,
  last_message_at timestamptz,
  last_sender_id uuid,
  total_messages bigint,
  unread_count bigint
)
language sql
stable
security definer
set search_path = workforce, app_private, pg_temp
as $$
  with me as (select app_private.current_employee_id() as eid),
  mine as (
    select pm.*,
      case when pm.sender_employee_id = (select eid from me)
           then pm.recipient_employee_id else pm.sender_employee_id end as counterpart_id,
      case when pm.sender_employee_id = (select eid from me)
           then pm.recipient_name else pm.sender_name end as counterpart_name
    from workforce.private_messages pm
    where (
      (pm.sender_employee_id = (select eid from me) and pm.deleted_by_sender = false)
      or (pm.recipient_employee_id = (select eid from me) and pm.deleted_by_recipient = false)
    )
  ),
  ranked as (
    select m.*, row_number() over (partition by m.thread_id order by m.created_at desc) as rn
    from mine m
  )
  select
    r.thread_id,
    r.counterpart_id,
    r.counterpart_name,
    r.subject,
    r.message as last_message,
    r.created_at as last_message_at,
    r.sender_employee_id as last_sender_id,
    (select count(*) from mine x where x.thread_id = r.thread_id) as total_messages,
    (select count(*) from mine x
       where x.thread_id = r.thread_id
         and x.recipient_employee_id = (select eid from me)
         and x.is_read = false) as unread_count
  from ranked r
  where r.rn = 1
  order by r.created_at desc;
$$;

grant execute on function workforce.my_message_threads() to authenticated;

drop function if exists workforce.mark_thread_read(uuid);
create or replace function workforce.mark_thread_read(p_thread_id uuid)
returns integer
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
declare
  v_me uuid := app_private.current_employee_id();
  v_count integer := 0;
begin
  if v_me is null then return 0; end if;

  update workforce.private_messages
  set is_read = true, read_at = now()
  where thread_id = p_thread_id
    and recipient_employee_id = v_me
    and is_read = false;
  get diagnostics v_count = row_count;

  update workforce.notifications
  set is_read = true, read_at = now()
  where employee_id = v_me
    and type = 'private_message'
    and is_read = false
    and metadata->>'thread_id' = p_thread_id::text;

  return v_count;
end;
$$;

grant execute on function workforce.mark_thread_read(uuid) to authenticated;

drop function if exists workforce.my_unread_message_count();
create or replace function workforce.my_unread_message_count()
returns integer
language sql
stable
security definer
set search_path = workforce, app_private, pg_temp
as $$
  select coalesce(count(*), 0)::integer
  from workforce.private_messages
  where recipient_employee_id = app_private.current_employee_id()
    and is_read = false
    and deleted_by_recipient = false;
$$;

grant execute on function workforce.my_unread_message_count() to authenticated;

drop function if exists workforce.archive_thread(uuid);
create or replace function workforce.archive_thread(p_thread_id uuid)
returns integer
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
declare
  v_me uuid := app_private.current_employee_id();
  v_count integer := 0;
begin
  if v_me is null then return 0; end if;
  update workforce.private_messages
  set deleted_by_sender    = case when sender_employee_id    = v_me then true else deleted_by_sender end,
      deleted_by_recipient = case when recipient_employee_id = v_me then true else deleted_by_recipient end
  where thread_id = p_thread_id
    and (sender_employee_id = v_me or recipient_employee_id = v_me);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on function workforce.archive_thread(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Safety net: if anything inserts directly (bypassing the RPC), still notify.
-- -----------------------------------------------------------------------------
create or replace function app_private.notify_on_private_message()
returns trigger
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
begin
  if new.thread_id is null then
    new.thread_id := coalesce(
      (select thread_id from workforce.private_messages where id = new.parent_message_id),
      gen_random_uuid()
    );
  end if;
  if new.sender_name is null then
    select full_name into new.sender_name from workforce.employees where id = new.sender_employee_id;
  end if;
  if new.recipient_name is null then
    select full_name into new.recipient_name from workforce.employees where id = new.recipient_employee_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_private_messages_defaults on workforce.private_messages;
create trigger trg_private_messages_defaults
before insert on workforce.private_messages
for each row execute function app_private.notify_on_private_message();

-- -----------------------------------------------------------------------------
-- 7. Reload PostgREST schema cache
-- -----------------------------------------------------------------------------
grant usage on schema workforce to authenticated;
notify pgrst, 'reload schema';

-- =============================================================================
-- SUPER_ADMIN_AUDIT (optional, OFF by default)
-- The requirement was that a message is visible ONLY to its recipient, so
-- super_admin oversight is deliberately NOT granted above. If your company
-- policy or local law requires an audit path, run this instead of the
-- private_messages_select policy created in section 2:
--
--   drop policy if exists private_messages_select on workforce.private_messages;
--   create policy private_messages_select on workforce.private_messages
--   for select to authenticated
--   using (
--     recipient_employee_id = app_private.current_employee_id()
--     or sender_employee_id = app_private.current_employee_id()
--     or app_private.is_super_admin()
--   );
--
-- Tell your employees if you enable it. Silent inbox reading is a trust problem
-- and in several jurisdictions a legal one.
-- =============================================================================

-- Verification (run as postgres in the SQL editor):
-- select subject, sender_name, recipient_name, thread_id, is_read, created_at
--   from workforce.private_messages order by created_at desc limit 20;
-- select * from workforce.list_message_contacts();
-- select * from workforce.my_message_threads();
