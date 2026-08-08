-- =============================================================================
-- ITCYBER Workforce OS — Messaging setup verification
--
-- Run this WHOLE file in the Supabase SQL Editor after 06_SECURE_MESSAGING.sql.
-- It changes nothing. It only reports.
--
-- Read the "status" column:
--   PASS = correct
--   FAIL = something is missing or wrong; the "detail" column says what
--   WARN = works, but check it is what you intended
--
-- Everything must say PASS before the app is considered ready.
-- =============================================================================

with checks as (

  -- 1. Table exists ----------------------------------------------------------
  select 1 as sort_order, 'Table: private_messages' as check_name,
    case when to_regclass('workforce.private_messages') is not null
         then 'PASS' else 'FAIL' end as status,
    coalesce(to_regclass('workforce.private_messages')::text,
             'Table missing. Re-run 06_SECURE_MESSAGING.sql.') as detail

  -- 2. Threading / soft-delete columns ---------------------------------------
  union all
  select 2, 'Columns: threading + archive',
    case when count(*) = 5 then 'PASS' else 'FAIL' end,
    'Found ' || count(*) || ' of 5 (' ||
      coalesce(string_agg(column_name, ', ' order by column_name), 'none') || ')'
  from information_schema.columns
  where table_schema = 'workforce' and table_name = 'private_messages'
    and column_name in ('thread_id','parent_message_id','priority',
                        'deleted_by_sender','deleted_by_recipient')

  -- 3. RLS switched on -------------------------------------------------------
  union all
  select 3, 'RLS enabled on private_messages',
    case when bool_or(relrowsecurity) then 'PASS' else 'FAIL' end,
    case when bool_or(relrowsecurity)
         then 'Row level security is active'
         else 'RLS IS OFF — every employee can read every message. Fix immediately.' end
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'workforce' and c.relname = 'private_messages'

  -- 4. All four policies present ---------------------------------------------
  union all
  select 4, 'Policies present (4 expected)',
    case when count(*) = 4 then 'PASS' else 'FAIL' end,
    'Found: ' || coalesce(string_agg(policyname, ', ' order by policyname), 'none')
  from pg_policies
  where schemaname = 'workforce' and tablename = 'private_messages'

  -- 5. THE MAIN FIX: juniors can send ----------------------------------------
  union all
  select 5, 'Junior employees CAN send',
    case
      when count(*) = 0 then 'FAIL'
      when bool_or(with_check ilike '%is_hr_or_admin%'
                or with_check ilike '%employees.manage%') then 'FAIL'
      else 'PASS'
    end,
    case
      when count(*) = 0 then 'INSERT policy missing entirely.'
      when bool_or(with_check ilike '%is_hr_or_admin%'
                or with_check ilike '%employees.manage%')
        then 'OLD POLICY STILL ACTIVE — insert still requires HR/admin. Re-run 06_SECURE_MESSAGING.sql.'
      else 'Any active employee may send as themselves.'
    end
  from pg_policies
  where schemaname = 'workforce' and tablename = 'private_messages'
    and cmd = 'INSERT'

  -- 6. THE OTHER MAIN FIX: strict two-party read -----------------------------
  union all
  select 6, 'Only sender + recipient can read',
    case
      when count(*) = 0 then 'FAIL'
      when bool_or(qual ilike '%has_permission%'
                or qual ilike '%is_hr_or_admin%') then 'FAIL'
      when bool_or(qual ilike '%is_super_admin%') then 'WARN'
      else 'PASS'
    end,
    case
      when count(*) = 0 then 'SELECT policy missing entirely.'
      when bool_or(qual ilike '%has_permission%' or qual ilike '%is_hr_or_admin%')
        then 'HR / employees.manage can still read OTHER PEOPLE''S messages. Re-run 06_SECURE_MESSAGING.sql.'
      when bool_or(qual ilike '%is_super_admin%')
        then 'Super admin audit access is ENABLED. Fine if deliberate — but tell your staff.'
      else 'Strict: a message row is visible only to its two parties.'
    end
  from pg_policies
  where schemaname = 'workforce' and tablename = 'private_messages'
    and cmd = 'SELECT'

  -- 7. Deletion blocked ------------------------------------------------------
  union all
  select 7, 'Client-side DELETE blocked',
    case when bool_or(qual ilike '%false%') then 'PASS' else 'WARN' end,
    coalesce(string_agg(qual, ' | '), 'No DELETE policy found')
  from pg_policies
  where schemaname = 'workforce' and tablename = 'private_messages'
    and cmd = 'DELETE'

  -- 8. Column-level UPDATE grants --------------------------------------------
  union all
  select 8, 'UPDATE limited to 4 columns',
    case when count(*) = 4 then 'PASS' else 'FAIL' end,
    'Updatable columns: ' ||
      coalesce(string_agg(column_name, ', ' order by column_name), 'none') ||
      ' (expected deleted_by_recipient, deleted_by_sender, is_read, read_at)'
  from information_schema.column_privileges
  where table_schema = 'workforce' and table_name = 'private_messages'
    and grantee = 'authenticated' and privilege_type = 'UPDATE'

  -- 9. RPC functions ---------------------------------------------------------
  union all
  select 9, 'RPC functions installed (6 expected)',
    case when count(*) = 6 then 'PASS' else 'FAIL' end,
    'Found ' || count(*) || ': ' ||
      coalesce(string_agg(p.proname, ', ' order by p.proname), 'none')
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'workforce'
    and p.proname in ('send_private_message','list_message_contacts',
                      'my_message_threads','mark_thread_read',
                      'my_unread_message_count','archive_thread')

  -- 10. Functions run as definer (so they can bypass RLS safely) -------------
  union all
  select 10, 'RPCs are SECURITY DEFINER',
    case when count(*) filter (where not p.prosecdef) = 0 and count(*) > 0
         then 'PASS' else 'FAIL' end,
    case when count(*) = 0 then 'No functions found.'
         else coalesce(nullif(string_agg(p.proname, ', ')
                filter (where not p.prosecdef), ''),
              'All 6 correctly marked SECURITY DEFINER') end
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'workforce'
    and p.proname in ('send_private_message','list_message_contacts',
                      'my_message_threads','mark_thread_read',
                      'my_unread_message_count','archive_thread')

  -- 11. EXECUTE granted to the logged-in role --------------------------------
  union all
  select 11, 'RPCs callable by authenticated',
    case when count(*) = 6 then 'PASS' else 'FAIL' end,
    'Granted on ' || count(*) || ' of 6 functions'
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'workforce'
    and p.proname in ('send_private_message','list_message_contacts',
                      'my_message_threads','mark_thread_read',
                      'my_unread_message_count','archive_thread')
    and has_function_privilege('authenticated', p.oid, 'EXECUTE')

  -- 12. Triggers -------------------------------------------------------------
  union all
  select 12, 'Triggers installed (2 expected)',
    case when count(*) = 2 then 'PASS' else 'FAIL' end,
    'Found: ' || coalesce(string_agg(tgname, ', ' order by tgname), 'none')
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'workforce' and c.relname = 'private_messages'
    and not t.tgisinternal

  -- 13. Indexes --------------------------------------------------------------
  union all
  select 13, 'Performance indexes',
    case when count(*) >= 4 then 'PASS' else 'WARN' end,
    'Found ' || count(*) || ' index(es) on private_messages'
  from pg_indexes
  where schemaname = 'workforce' and tablename = 'private_messages'

  -- 14. Legacy rows backfilled ----------------------------------------------
  union all
  select 14, 'Existing messages have a thread_id',
    case when count(*) filter (where thread_id is null) = 0 then 'PASS' else 'FAIL' end,
    count(*) || ' message(s) total, ' ||
      count(*) filter (where thread_id is null) || ' missing thread_id'
  from workforce.private_messages

  -- 15. Auth linkage — the #1 cause of "no employee profile" -----------------
  union all
  select 15, 'Employees linked to Auth users',
    case
      when count(*) = 0 then 'FAIL'
      when count(*) filter (where auth_user_id is null) > 0 then 'WARN'
      else 'PASS'
    end,
    count(*) || ' employee(s), ' ||
      count(*) filter (where auth_user_id is not null) || ' linked to a login, ' ||
      count(*) filter (where auth_user_id is null) || ' unlinked' ||
      case when count(*) filter (where auth_user_id is null) > 0
           then ' — unlinked staff cannot log in. Run 04_LINK_EXISTING_5_USERS.sql.'
           else '' end
  from workforce.employees

  -- 16. Active recipients available -----------------------------------------
  union all
  select 16, 'Active employees to message',
    case when count(*) >= 2 then 'PASS' else 'WARN' end,
    count(*) || ' employee(s) are active/on_leave' ||
      case when count(*) < 2
           then ' — you need at least 2 for the recipient list to show anyone.'
           else '' end
  from workforce.employees
  where account_status in ('active','on_leave')
)
select check_name, status, detail
from checks
order by sort_order;


-- =============================================================================
-- SUMMARY — run this second. One row. This is the answer to
-- "is Supabase ready?"
-- =============================================================================
with checks as (
  select
    (to_regclass('workforce.private_messages') is not null) as tbl,
    (select count(*) from information_schema.columns
      where table_schema='workforce' and table_name='private_messages'
        and column_name in ('thread_id','parent_message_id','priority',
                            'deleted_by_sender','deleted_by_recipient')) as cols,
    (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='workforce' and p.proname in
        ('send_private_message','list_message_contacts','my_message_threads',
         'mark_thread_read','my_unread_message_count','archive_thread')) as fns,
    (select count(*) from pg_policies
      where schemaname='workforce' and tablename='private_messages') as pols,
    (select bool_or(with_check ilike '%is_hr_or_admin%'
                 or with_check ilike '%employees.manage%')
       from pg_policies where schemaname='workforce'
        and tablename='private_messages' and cmd='INSERT') as junior_blocked,
    (select bool_or(qual ilike '%has_permission%' or qual ilike '%is_hr_or_admin%')
       from pg_policies where schemaname='workforce'
        and tablename='private_messages' and cmd='SELECT') as hr_can_snoop
)
select
  case
    when tbl and cols = 5 and fns = 6 and pols = 4
         and not coalesce(junior_blocked, true)
         and not coalesce(hr_can_snoop, true)
    then '✅ READY — messaging is correctly installed. Go test it in the app.'
    else '❌ NOT READY — see the FAIL rows in the first result set above.'
  end as verdict,
  tbl as table_ok, cols as columns_found, fns as functions_found,
  pols as policies_found,
  coalesce(junior_blocked, true) as juniors_still_blocked,
  coalesce(hr_can_snoop, true) as hr_can_read_others
from checks;


-- =============================================================================
-- OPTIONAL — end-to-end smoke test from SQL.
-- These run as the postgres superuser, so they check that the FUNCTIONS work.
-- They do NOT test RLS (superuser bypasses it) — test RLS in the app instead.
-- =============================================================================

-- Who is currently linked and could message whom:
-- select employee_id, full_name, account_status, (auth_user_id is not null) as can_login
-- from workforce.employees order by full_name;

-- Existing conversations:
-- select subject, sender_name, recipient_name, priority, is_read, created_at
-- from workforce.private_messages order by created_at desc limit 20;


-- =============================================================================
-- DIAGNOSTIC — run this third if the verdict said NOT READY.
-- It prints the ACTUAL policy text currently on the table so you can see
-- exactly which rule is wrong.
--
-- What correct output looks like:
--   INSERT policy  -> mentions is_active_employee, NOT is_hr_or_admin
--   SELECT policy  -> mentions ONLY sender_employee_id / recipient_employee_id
--
-- If INSERT still mentions is_hr_or_admin or employees.manage, you are seeing
-- the OLD policy from 05_CLIENT_PRIVACY_PATCH.sql. That happens when 05 is run
-- AFTER 06. The fix is simply to run 06_SECURE_MESSAGING.sql again — it is
-- idempotent and does not delete any messages.
-- =============================================================================
select
  policyname,
  cmd as applies_to,
  case
    when cmd = 'INSERT' and (with_check ilike '%is_hr_or_admin%'
                          or with_check ilike '%employees.manage%')
      then '❌ OLD POLICY — juniors are blocked. Re-run 06_SECURE_MESSAGING.sql.'
    when cmd = 'SELECT' and (qual ilike '%has_permission%'
                          or qual ilike '%is_hr_or_admin%')
      then '❌ OLD POLICY — HR can read other people''s messages. Re-run 06_SECURE_MESSAGING.sql.'
    else '✅ correct'
  end as assessment,
  coalesce(qual, with_check) as policy_rule
from pg_policies
where schemaname = 'workforce' and tablename = 'private_messages'
order by cmd;
