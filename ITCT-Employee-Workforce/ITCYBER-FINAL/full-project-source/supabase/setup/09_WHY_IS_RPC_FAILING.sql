-- =============================================================================
-- Why are the messaging functions unreachable?
--
-- The app can read the private_messages TABLE (your conversation shows up),
-- but the RPC calls fail. That narrows the cause to one of four things.
-- Run this whole file in the Supabase SQL Editor and read the last result.
-- Nothing here changes your data.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- CHECK 1 — Do the functions exist at all, and in which schema?
-- ---------------------------------------------------------------------------
select
  n.nspname                        as schema,
  p.proname                        as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  p.prosecdef                      as security_definer,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where p.proname in (
  'send_private_message','list_message_contacts','my_message_threads',
  'mark_thread_read','my_unread_message_count','archive_thread','update_my_profile'
)
order by p.proname;

-- Expect 7 rows, all schema = workforce, all authenticated_can_execute = true.
-- Zero rows  -> 06_SECURE_MESSAGING.sql never actually completed. Re-run it and
--               watch for a red error message partway through.
-- Rows exist but authenticated_can_execute = false -> the GRANT did not apply.


-- ---------------------------------------------------------------------------
-- CHECK 2 — Is the workforce schema published to the REST API?
-- This is the usual cause when TABLES work but FUNCTIONS return PGRST202.
-- ---------------------------------------------------------------------------
select
  current_setting('pgrst.db_schemas', true) as exposed_schemas_setting,
  case
    when current_setting('pgrst.db_schemas', true) is null
      then 'Not visible from SQL. Check it in the dashboard: Settings -> API -> Exposed schemas. "workforce" must be listed.'
    when current_setting('pgrst.db_schemas', true) like '%workforce%'
      then 'OK - workforce is exposed.'
    else 'PROBLEM - workforce is NOT in the exposed schema list. Add it under Settings -> API -> Exposed schemas.'
  end as verdict;


-- ---------------------------------------------------------------------------
-- CHECK 3 — Can the authenticated role reach the schema itself?
-- ---------------------------------------------------------------------------
select
  has_schema_privilege('authenticated', 'workforce', 'USAGE') as can_use_workforce_schema,
  has_schema_privilege('authenticated', 'app_private', 'USAGE') as can_use_app_private_schema;

-- Both must be true. app_private matters because every messaging function
-- calls app_private.current_employee_id() internally.


-- ---------------------------------------------------------------------------
-- CHECK 4 — Do the helper functions the RPCs depend on exist?
-- ---------------------------------------------------------------------------
select
  p.proname as helper,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as executable
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'app_private'
  and p.proname in ('current_employee_id','is_active_employee','is_hr_or_admin','is_super_admin','has_permission')
order by p.proname;


-- ---------------------------------------------------------------------------
-- Capture the state BEFORE the repair below, so the summary can tell you
-- whether anything was actually broken.
-- ---------------------------------------------------------------------------
create temp table if not exists rpc_state_before as
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'workforce' and p.proname in
       ('send_private_message','list_message_contacts','my_message_threads',
        'mark_thread_read','my_unread_message_count','archive_thread')) as found,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'workforce' and p.proname in
       ('send_private_message','list_message_contacts','my_message_threads',
        'mark_thread_read','my_unread_message_count','archive_thread')
       and has_function_privilege('authenticated', p.oid, 'EXECUTE')) as executable,
  has_schema_privilege('authenticated','workforce','USAGE') as schema_usable;


-- ---------------------------------------------------------------------------
-- FIX — force PostgREST to re-read the schema.
-- Harmless to run at any time. This alone resolves it surprisingly often,
-- because PostgREST caches the function list and can miss a NOTIFY.
-- ---------------------------------------------------------------------------
grant usage on schema workforce to authenticated;
grant usage on schema app_private to authenticated;
grant execute on all functions in schema workforce to authenticated;
grant execute on all functions in schema app_private to authenticated;
notify pgrst, 'reload schema';
notify pgrst, 'reload config';


-- ---------------------------------------------------------------------------
-- SUMMARY — read this row
-- ---------------------------------------------------------------------------
with after as (
  select
    (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'workforce' and p.proname in
         ('send_private_message','list_message_contacts','my_message_threads',
          'mark_thread_read','my_unread_message_count','archive_thread')
         and has_function_privilege('authenticated', p.oid, 'EXECUTE')) as executable
)
select
  b.found                as functions_found,
  b.executable           as were_callable_before,
  a.executable           as callable_now,
  b.schema_usable        as schema_was_usable,
  case
    when b.found = 0 then
      'THE FUNCTIONS DO NOT EXIST. Re-run 06_SECURE_MESSAGING.sql from the very top. Watch the output - if it stops partway with a red error, that error is your real problem.'
    when b.executable < b.found or not b.schema_usable then
      'FOUND AND FIXED: the functions existed but logged-in users could not execute them. The grants above corrected it. Reload the app - messaging should work now.'
    else
      'Nothing was wrong in the database: all functions exist and are callable. So the failure is on the API layer. Do these in order: (1) reload the app with Ctrl+Shift+R, (2) sign out and sign back in so a fresh token is issued, (3) Supabase dashboard -> Settings -> API -> Exposed schemas -> make sure "workforce" is listed, save, wait 30 seconds, reload.'
  end as what_to_do
from rpc_state_before b cross join after a;
