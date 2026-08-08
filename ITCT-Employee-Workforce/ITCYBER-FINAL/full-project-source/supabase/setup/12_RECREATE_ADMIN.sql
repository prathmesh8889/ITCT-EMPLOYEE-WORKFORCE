-- =============================================================================
-- Recreate the admin login — kautuk@itcyber.in
--
-- READ THIS FIRST
-- You asked to delete the admin and recreate it. This file does the same job
-- WITHOUT deleting anything, because deleting is riskier than it looks:
--
--   * workforce.employees is referenced by attendance_records, private_messages
--     and audit_logs with ON DELETE RESTRICT. Postgres will simply refuse the
--     delete once that person has any history.
--   * If this is your only super_admin and the delete succeeds, nobody is left
--     who can grant the role back. You would be locked out of your own system.
--
-- What runs below rebuilds the account to a known-good state instead:
--   creates the login if missing, resets the password, confirms the email,
--   creates or repairs the employee record, and sets the super_admin role.
--
-- The outcome is identical to a fresh account, with none of the risk.
-- A genuinely destructive delete is at the very bottom, commented out.
--
-- Run the whole file in the Supabase SQL Editor.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. SET THESE FOUR VALUES, then run the whole file.
--    Plain SET is used rather than psql's \set, because the Supabase SQL
--    Editor is not psql and does not understand backslash commands.
-- ---------------------------------------------------------------------------
set app.admin_email    = 'kautuk@itcyber.in';
set app.admin_password = 'Kautuk@2026';
set app.admin_name     = 'Kautuk Ade';
set app.admin_code     = 'ITC-ADM-001';

create extension if not exists pgcrypto;


-- ---------------------------------------------------------------------------
-- 1. BEFORE — what exists right now
-- ---------------------------------------------------------------------------
select
  'Login in auth.users'  as item,
  (select count(*) from auth.users where lower(email) = lower(current_setting('app.admin_email')))::text as value
union all
select 'Email confirmed',
  coalesce((select (email_confirmed_at is not null)::text from auth.users
            where lower(email) = lower(current_setting('app.admin_email'))), 'no login')
union all
select 'Employee record',
  (select count(*) from workforce.employees where lower(company_email) = lower(current_setting('app.admin_email')))::text
union all
select 'Total super admins',
  (select count(*)::text from workforce.employees e
   join workforce.roles r on r.id = e.role_id
   where r.code = 'super_admin' and e.account_status = 'active');


-- ---------------------------------------------------------------------------
-- 2. REBUILD THE LOGIN
--    Supabase needs a row in auth.users AND a matching row in auth.identities.
--    A user created without an identity row can fail to sign in with a
--    password, which is a common cause of "Invalid login credentials" on
--    accounts that appear to exist.
--    Column names in auth.identities differ between Supabase versions, so this
--    block inspects the table before writing to it.
-- ---------------------------------------------------------------------------
do $rebuild$
declare
  v_email    text := lower(trim(current_setting('app.admin_email')));
  v_password text := current_setting('app.admin_password');
  v_user_id  uuid;
  v_has_provider_id boolean;
  v_has_id_column   boolean;
begin
  select id into v_user_id from auth.users where lower(email) = v_email;

  if v_user_id is null then
    v_user_id := gen_random_uuid();
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    ) values (
      v_user_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      v_email, crypt(v_password, gen_salt('bf')),
      now(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
      jsonb_build_object('full_name', current_setting('app.admin_name')),
      now(), now()
    );
    raise notice 'Created a new login for %', v_email;
  else
    update auth.users set
      encrypted_password = crypt(v_password, gen_salt('bf')),
      email_confirmed_at = coalesce(email_confirmed_at, now()),
      banned_until       = null,
      updated_at         = now()
    where id = v_user_id;
    raise notice 'Reset the existing login for %', v_email;
  end if;

  -- Matching identity row for the email provider.
  select exists (select 1 from information_schema.columns
                 where table_schema='auth' and table_name='identities' and column_name='provider_id')
    into v_has_provider_id;
  select exists (select 1 from information_schema.columns
                 where table_schema='auth' and table_name='identities' and column_name='id')
    into v_has_id_column;

  if not exists (
    select 1 from auth.identities
    where user_id = v_user_id and provider = 'email'
  ) then
    if v_has_provider_id and v_has_id_column then
      execute format(
        'insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
         values (%L, %L, %L, %L::jsonb, %L, now(), now(), now())',
        gen_random_uuid(), v_user_id, v_user_id::text,
        jsonb_build_object('sub', v_user_id::text, 'email', v_email, 'email_verified', true)::text,
        'email');
    elsif v_has_provider_id then
      execute format(
        'insert into auth.identities (user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
         values (%L, %L, %L::jsonb, %L, now(), now(), now())',
        v_user_id, v_user_id::text,
        jsonb_build_object('sub', v_user_id::text, 'email', v_email, 'email_verified', true)::text,
        'email');
    else
      execute format(
        'insert into auth.identities (id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
         values (%L, %L, %L::jsonb, %L, now(), now(), now())',
        gen_random_uuid(), v_user_id,
        jsonb_build_object('sub', v_user_id::text, 'email', v_email, 'email_verified', true)::text,
        'email');
    end if;
    raise notice 'Created the email identity row.';
  end if;
end
$rebuild$;


-- ---------------------------------------------------------------------------
-- 3. REBUILD THE EMPLOYEE RECORD and make it super_admin
-- ---------------------------------------------------------------------------
do $employee$
declare
  v_email   text := lower(trim(current_setting('app.admin_email')));
  v_user_id uuid;
  v_role    uuid;
  v_dept    uuid;
  v_desig   uuid;
  v_shift   uuid;
  v_emp     uuid;
begin
  select id into v_user_id from auth.users where lower(email) = v_email;
  select id into v_role  from workforce.roles where code = 'super_admin';
  select id into v_dept  from workforce.departments where code = 'MGT' limit 1;
  select id into v_desig from workforce.designations
    where title in ('Managing Director','Super Admin') order by title limit 1;
  select id into v_shift from workforce.shifts limit 1;

  if v_role is null then
    raise exception 'No super_admin role exists. Run 01_FULL_DATABASE_SETUP.sql first.';
  end if;

  select id into v_emp from workforce.employees where lower(company_email) = v_email;

  if v_emp is null then
    insert into workforce.employees (
      auth_user_id, employee_id, full_name, company_email, joining_date,
      department_id, designation_id, role_id, shift_id,
      employment_type, work_location, work_mode, account_status
    ) values (
      v_user_id, current_setting('app.admin_code'), current_setting('app.admin_name'), v_email, current_date,
      v_dept, v_desig, v_role, v_shift,
      'Full Time', 'Yavatmal', 'Hybrid', 'active'
    );
    raise notice 'Created the employee record.';
  else
    update workforce.employees set
      auth_user_id   = v_user_id,
      full_name      = coalesce(nullif(full_name, ''), current_setting('app.admin_name')),
      role_id        = v_role,
      account_status = 'active',
      department_id  = coalesce(department_id, v_dept),
      designation_id = coalesce(designation_id, v_desig),
      shift_id       = coalesce(shift_id, v_shift),
      updated_at     = now()
    where id = v_emp;
    raise notice 'Repaired the existing employee record and restored super_admin.';
  end if;
end
$employee$;


-- ---------------------------------------------------------------------------
-- 4. AFTER — confirm it will work
-- ---------------------------------------------------------------------------
select
  u.email,
  (u.encrypted_password = crypt(current_setting('app.admin_password'), u.encrypted_password)) as password_works,
  (u.email_confirmed_at is not null)                                    as email_confirmed,
  (u.banned_until is null or u.banned_until < now())                    as not_banned,
  exists (select 1 from auth.identities i
          where i.user_id = u.id and i.provider = 'email')              as has_email_identity,
  e.employee_id,
  e.full_name,
  r.code                                                                as role,
  e.account_status
from auth.users u
left join workforce.employees e on e.auth_user_id = u.id
left join workforce.roles r     on r.id = e.role_id
where lower(u.email) = lower(current_setting('app.admin_email'));

-- Every boolean above must be true, role must be super_admin,
-- and account_status must be active.

select
  case
    when not exists (select 1 from auth.users where lower(email) = lower(current_setting('app.admin_email')))
      then '❌ Login still missing. Something above failed — read the messages panel.'
    when not exists (
      select 1 from auth.users u
      join workforce.employees e on e.auth_user_id = u.id
      join workforce.roles r on r.id = e.role_id
      where lower(u.email) = lower(current_setting('app.admin_email'))
        and r.code = 'super_admin' and e.account_status = 'active')
      then '❌ Login exists but is not linked to an active super_admin employee record.'
    else '✅ DONE — sign in with ' || current_setting('app.admin_email') || ' and the password set at the top of this file. Change it after signing in.'
  end as result;


-- =============================================================================
-- 5. DESTRUCTIVE OPTION — only if you really do want a delete first
--
-- Do NOT run this unless another active super_admin exists. Check with:
--     select e.full_name, e.company_email from workforce.employees e
--     join workforce.roles r on r.id = e.role_id
--     where r.code = 'super_admin' and e.account_status = 'active';
--
-- Deleting will fail outright if this person has attendance records, messages
-- or audit history, because those foreign keys are ON DELETE RESTRICT. That is
-- a safety feature, not a bug — it stops you erasing an audit trail.
--
-- If you are sure, uncomment and run these two statements, then re-run
-- sections 2 and 3 above to build the account back.
-- -----------------------------------------------------------------------------
-- delete from workforce.employees where lower(company_email) = lower('kautuk@itcyber.in');
-- delete from auth.users             where lower(email)         = lower('kautuk@itcyber.in');
-- =============================================================================
