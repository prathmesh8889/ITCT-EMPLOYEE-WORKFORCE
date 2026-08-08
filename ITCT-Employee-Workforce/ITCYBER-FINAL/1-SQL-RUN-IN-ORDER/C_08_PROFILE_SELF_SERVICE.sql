-- =============================================================================
-- ITCYBER Workforce OS — Employee profile self-service
-- Run in the Supabase SQL Editor, after 06_SECURE_MESSAGING.sql.
-- Safe to run more than once.
--
-- THE BUG THIS FIXES
-- "My Profile → Edit profile" saved nothing. The browser sent a direct PATCH to
-- workforce.employees, but the employees_update RLS policy requires
-- is_hr_or_admin() or has_permission('employees.manage'). A normal employee
-- therefore matched ZERO rows. PostgREST returns 200 OK with an empty array for
-- that — not an error — so the app cheerfully showed "Profile updated." while
-- nothing had changed.
--
-- THE FIX
-- A SECURITY DEFINER function that lets an employee update only their own row,
-- and only the columns a person should control about themselves. Employment
-- facts (role, department, designation, salary, joining date, account status,
-- employee ID) stay HR-controlled and are not reachable through this function.
-- =============================================================================

set search_path = workforce, app_private, public;

drop function if exists workforce.update_my_profile(text, text, text, text, text, text, text, text, text, text, jsonb);

create or replace function workforce.update_my_profile(
  p_full_name                 text  default null,
  p_personal_email            text  default null,
  p_mobile_number             text  default null,
  p_alternative_mobile_number text  default null,
  p_current_address           text  default null,
  p_permanent_address         text  default null,
  p_emergency_contact_name    text  default null,
  p_emergency_contact_number  text  default null,
  p_profile_photo_url         text  default null,
  p_work_location             text  default null,
  p_skills                    jsonb default null
)
returns workforce.employees
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
declare
  v_me  uuid;
  v_old workforce.employees;
  v_row workforce.employees;
begin
  v_me := app_private.current_employee_id();
  if v_me is null then
    raise exception 'No employee profile is linked to this login.' using errcode = '42501';
  end if;
  if not app_private.is_active_employee() then
    raise exception 'Your employee account is not active.' using errcode = '42501';
  end if;

  select * into v_old from workforce.employees where id = v_me;

  -- Parameter semantics, applied to every field below:
  --   NULL          -> leave the existing value untouched
  --   empty string  -> clear the field (set to NULL)
  --   any value     -> store it
  update workforce.employees set
    full_name = case
      when p_full_name is null or btrim(p_full_name) = '' then full_name
      else btrim(p_full_name) end,

    personal_email = case
      when p_personal_email is null then personal_email
      when btrim(p_personal_email) = '' then null
      else lower(btrim(p_personal_email)) end,

    mobile_number = case
      when p_mobile_number is null then mobile_number
      when btrim(p_mobile_number) = '' then null
      else btrim(p_mobile_number) end,

    alternative_mobile_number = case
      when p_alternative_mobile_number is null then alternative_mobile_number
      when btrim(p_alternative_mobile_number) = '' then null
      else btrim(p_alternative_mobile_number) end,

    current_address = case
      when p_current_address is null then current_address
      when btrim(p_current_address) = '' then null
      else btrim(p_current_address) end,

    permanent_address = case
      when p_permanent_address is null then permanent_address
      when btrim(p_permanent_address) = '' then null
      else btrim(p_permanent_address) end,

    emergency_contact_name = case
      when p_emergency_contact_name is null then emergency_contact_name
      when btrim(p_emergency_contact_name) = '' then null
      else btrim(p_emergency_contact_name) end,

    emergency_contact_number = case
      when p_emergency_contact_number is null then emergency_contact_number
      when btrim(p_emergency_contact_number) = '' then null
      else btrim(p_emergency_contact_number) end,

    profile_photo_url = case
      when p_profile_photo_url is null then profile_photo_url
      when btrim(p_profile_photo_url) = '' then null
      else btrim(p_profile_photo_url) end,

    work_location = case
      when p_work_location is null then work_location
      when btrim(p_work_location) = '' then null
      else btrim(p_work_location) end,

    -- skills is jsonb NOT NULL DEFAULT '[]'. Never allow a null in.
    skills = case
      when p_skills is null then skills
      when jsonb_typeof(p_skills) = 'array' then p_skills
      else skills end,

    updated_at = now()
  where id = v_me
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Profile update failed: employee row not found.' using errcode = 'P0002';
  end if;

  -- Self-service edits are auditable. A name change in particular should be
  -- traceable, since it is the one identity field an employee can alter here.
  begin
    insert into workforce.audit_logs (
      actor_user_id, actor_employee_id, actor, action,
      entity_type, entity_id, old_value, new_value
    ) values (
      auth.uid(), v_me, v_row.full_name, 'employee.profile_self_updated',
      'employee', v_me,
      jsonb_build_object(
        'full_name', v_old.full_name,
        'personal_email', v_old.personal_email,
        'mobile_number', v_old.mobile_number,
        'work_location', v_old.work_location
      ),
      jsonb_build_object(
        'full_name', v_row.full_name,
        'personal_email', v_row.personal_email,
        'mobile_number', v_row.mobile_number,
        'work_location', v_row.work_location
      )
    );
  exception when others then
    -- Auditing must never block the employee from saving their own details.
    null;
  end;

  return v_row;
end;
$$;

grant execute on function workforce.update_my_profile(
  text, text, text, text, text, text, text, text, text, text, jsonb
) to authenticated;


-- -----------------------------------------------------------------------------
-- Documents: stamp uploaded_by automatically.
-- The Add Document form never set it, so every row had a null owner.
-- -----------------------------------------------------------------------------
create or replace function app_private.stamp_document_uploader()
returns trigger
language plpgsql
security definer
set search_path = workforce, app_private, pg_temp
as $$
begin
  if new.uploaded_by is null then
    new.uploaded_by := app_private.current_employee_id();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_company_documents_stamp on workforce.company_documents;
create trigger trg_company_documents_stamp
before insert or update on workforce.company_documents
for each row execute function app_private.stamp_document_uploader();


-- -----------------------------------------------------------------------------
-- Let an employee see documents they uploaded themselves, even as drafts.
-- Previously only Published documents were visible to non-HR staff, so a
-- manager with documents.manage could add a Draft and then not see it.
-- -----------------------------------------------------------------------------
drop policy if exists company_documents_select on workforce.company_documents;
create policy company_documents_select on workforce.company_documents
for select to authenticated
using (
  (status = 'Published' and app_private.is_active_employee())
  or app_private.is_hr_or_admin()
  or app_private.has_permission('documents.manage')
  or uploaded_by = app_private.current_employee_id()
);

notify pgrst, 'reload schema';

-- =============================================================================
-- Verification
-- =============================================================================
select
  case
    when to_regprocedure('workforce.update_my_profile(text,text,text,text,text,text,text,text,text,text,jsonb)') is not null
     and exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                 where c.relname = 'company_documents' and t.tgname = 'trg_company_documents_stamp')
    then '✅ READY — employees can edit their own profile, documents stamp their uploader.'
    else '❌ NOT READY — re-run this file and read the error above.'
  end as verdict;

-- What an employee may change about themselves:
--   full name, personal email, mobile, alternate mobile, current address,
--   permanent address, emergency contact name/number, photo URL, work location, skills
--
-- What stays HR-controlled (deliberately NOT in the function):
--   employee ID, company email, role, department, designation, reporting manager,
--   joining date, employment type, work mode, shift, probation dates,
--   salary reference, account status
--
-- To stop employees renaming themselves, delete the full_name branch from the
-- UPDATE above and remove p_full_name from the signature.
