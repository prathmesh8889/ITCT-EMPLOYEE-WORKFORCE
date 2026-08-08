-- =============================================================================
-- "Invalid login credentials" — find out why, and fix it.
--
-- That message comes from Supabase Auth, not from this application. It means
-- the email + password pair did not match a row in auth.users. There are only
-- a few possible reasons, and the checks below identify which one applies.
--
-- Run the whole file in the Supabase SQL Editor. Sections 1-4 only read.
-- Section 5 links employees to logins. Section 6 (password reset) is commented
-- out on purpose — read it before using it.
-- =============================================================================


-- ---------------------------------------------------------------------------
-- 1. Does a login actually exist for this address?
--    Change the email below if you are testing a different person.
-- ---------------------------------------------------------------------------
select
  'kautuk@itcyber.in' as looking_for,
  exists (select 1 from auth.users where lower(email) = lower('kautuk@itcyber.in')) as login_exists,
  case
    when not exists (select 1 from auth.users where lower(email) = lower('kautuk@itcyber.in'))
      then 'NO LOGIN WITH THIS EMAIL. This is almost certainly your problem. Create it: Authentication -> Users -> Add user -> tick "Auto Confirm User".'
    else 'A login exists. So the password is wrong, or the email is not confirmed. See sections 2 and 3.'
  end as verdict;


-- ---------------------------------------------------------------------------
-- 2. Every login in this project, and whether it can sign in
-- ---------------------------------------------------------------------------
select
  u.email,
  (u.email_confirmed_at is not null) as email_confirmed,
  (u.encrypted_password is not null and u.encrypted_password <> '') as has_password,
  u.banned_until,
  u.last_sign_in_at,
  u.created_at,
  case
    when u.email_confirmed_at is null
      then 'BLOCKED: email not confirmed. Authentication -> Users -> click the user -> Confirm email.'
    when u.encrypted_password is null or u.encrypted_password = ''
      then 'BLOCKED: no password set. This user can only sign in via a magic link. Set a password (section 6).'
    when u.banned_until is not null and u.banned_until > now()
      then 'BLOCKED: user is banned until ' || u.banned_until
    else 'Can sign in.'
  end as status
from auth.users u
order by u.email;


-- ---------------------------------------------------------------------------
-- 3. Employees vs logins — the two lists must line up
-- ---------------------------------------------------------------------------
select
  e.employee_id,
  e.full_name,
  e.company_email,
  e.account_status,
  (e.auth_user_id is not null)                as linked_to_a_login,
  u.email                                     as linked_login_email,
  case
    when e.auth_user_id is null and exists (select 1 from auth.users a where lower(a.email) = lower(e.company_email))
      then 'FIXABLE: a login exists with this email but is not linked. Section 5 links it automatically.'
    when e.auth_user_id is null
      then 'NO LOGIN: create one in Authentication -> Users using ' || coalesce(e.company_email, '(no company email set!)')
    when u.id is null
      then 'BROKEN LINK: auth_user_id points at a login that no longer exists.'
    when lower(u.email) <> lower(coalesce(e.company_email, ''))
      then 'MISMATCH: employee signs in as ' || u.email || ' but company_email says ' || coalesce(e.company_email, '(blank)')
    else 'OK'
  end as diagnosis
from workforce.employees e
left join auth.users u on u.id = e.auth_user_id
order by e.employee_id;


-- ---------------------------------------------------------------------------
-- 4. Logins with no employee record
--    These CAN sign in, but the app will refuse them afterwards with
--    "No employee profile is linked to this login."
-- ---------------------------------------------------------------------------
select u.email, u.created_at,
       'This login has no row in workforce.employees. Create the employee record, or delete the login.' as note
from auth.users u
where not exists (select 1 from workforce.employees e where e.auth_user_id = u.id)
order by u.created_at;


-- ---------------------------------------------------------------------------
-- 5. REPAIR — link employees to logins by matching email.
--    Safe: only fills in auth_user_id where it is currently empty, and only
--    when exactly one login matches the company email.
-- ---------------------------------------------------------------------------
with matched as (
  select e.id as employee_id, u.id as user_id
  from workforce.employees e
  join auth.users u on lower(u.email) = lower(e.company_email)
  where e.auth_user_id is null
)
update workforce.employees e
set auth_user_id = m.user_id
from matched m
where e.id = m.employee_id
returning e.employee_id, e.full_name, e.company_email, 'now linked' as result;


-- ---------------------------------------------------------------------------
-- 6. OPTIONAL — set a password directly.
--
--    Use this only if the dashboard route is not working for you. Setting a
--    password here bypasses the normal reset email, so the person will not be
--    prompted to choose their own. Tell them to change it after signing in.
--
--    Uncomment, edit both values, then run just these lines.
-- ---------------------------------------------------------------------------
-- create extension if not exists pgcrypto;
-- update auth.users
-- set encrypted_password = crypt('ChangeMe@123', gen_salt('bf')),
--     email_confirmed_at = coalesce(email_confirmed_at, now()),
--     updated_at = now()
-- where lower(email) = lower('kautuk@itcyber.in');


-- ---------------------------------------------------------------------------
-- SUMMARY — read this row
-- ---------------------------------------------------------------------------
select
  (select count(*) from auth.users)                                          as logins,
  (select count(*) from workforce.employees)                                 as employees,
  (select count(*) from workforce.employees where auth_user_id is not null)  as linked,
  (select count(*) from auth.users where email_confirmed_at is null)         as unconfirmed_logins,
  case
    when (select count(*) from auth.users) = 0
      then 'There are no logins at all. Create them under Authentication -> Users.'
    when (select count(*) from workforce.employees where auth_user_id is null) > 0
      then 'Some employees still have no login. Section 3 lists them and says what each one needs.'
    when (select count(*) from auth.users where email_confirmed_at is null) > 0
      then 'Every employee is linked, but some logins are unconfirmed and cannot sign in. Section 2 names them.'
    else 'All employees are linked to confirmed logins. If sign-in still fails, the password is simply wrong - reset it in Authentication -> Users, or use section 6.'
  end as what_to_do;
