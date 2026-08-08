-- Default Workforce OS configuration. Safe to run after the main migration.

insert into workforce.roles (name, code, description, configurable) values
  ('Super Admin','super_admin','Complete system access',false),
  ('HR Admin','hr_admin','Employee and HR operations',true),
  ('Department Manager','department_manager','Department operations and approvals',true),
  ('Team Leader','team_leader','Assigned team operations',true),
  ('Employee','employee','Self-service employee access',true)
on conflict (code) do update set name = excluded.name, description = excluded.description;

insert into workforce.permissions (module, permission, description) values
  ('Employees','employees.manage','Create, update and deactivate employees'),
  ('Attendance','attendance.manage','Manage attendance and corrections'),
  ('Leave','leave.manage','Manage leave requests and balances'),
  ('Tasks','tasks.assign','Create and assign tasks'),
  ('Reports','reports.review','Review and approve daily reports'),
  ('Documents','documents.manage','Manage employee and company documents'),
  ('Assets','assets.manage','Manage employee assets'),
  ('Settings','settings.manage','Manage system settings'),
  ('Audit','audit.view','View audit logs'),
  ('Team','team.view','View assigned department or team members'),
  ('Announcements','announcements.manage','Create and manage announcements'),
  ('Training','training.manage','Create and assign training'),
  ('Leave','leave.final_approve','Give final HR approval to leave requests')
on conflict (permission) do update set module = excluded.module, description = excluded.description;

insert into workforce.role_permissions (role_id, permission_id)
select r.id, p.id from workforce.roles r cross join workforce.permissions p
where r.code = 'super_admin'
on conflict do nothing;

insert into workforce.role_permissions (role_id, permission_id)
select r.id, p.id from workforce.roles r join workforce.permissions p on p.permission in ('employees.manage','attendance.manage','leave.manage','leave.final_approve','documents.manage','assets.manage','training.manage')
where r.code = 'hr_admin'
on conflict do nothing;

insert into workforce.role_permissions (role_id, permission_id)
select r.id, p.id from workforce.roles r join workforce.permissions p on p.permission in ('tasks.assign','reports.review','leave.manage','team.view','announcements.manage','training.manage')
where r.code in ('department_manager','team_leader')
on conflict do nothing;

insert into workforce.departments (name, code, status) values
  ('Management','MGT','Active'),
  ('Human Resources','HR','Active'),
  ('Sales','SAL','Active'),
  ('Lead Generation','LGE','Active'),
  ('Development','DEV','Active'),
  ('AI Automation','AIA','Active'),
  ('Digital Marketing','MKT','Active'),
  ('Customer Support','SUP','Active'),
  ('Operations','OPS','Active')
on conflict (code) do update set name = excluded.name, status = excluded.status;

insert into workforce.designations (department_id, title, prefix)
select d.id, x.title, x.prefix
from workforce.departments d
join (values
  ('Management','Managing Director','ADM'),
  ('Human Resources','HR Admin','HR'),
  ('Human Resources','HR Executive','HR'),
  ('Sales','Sales Manager','SM'),
  ('Sales','Business Development Executive','BDE'),
  ('Sales','Client Relationship Executive','CRE'),
  ('Lead Generation','Lead Generation Manager','LGM'),
  ('Lead Generation','Lead Generation Executive','LGE'),
  ('Lead Generation','Lead Researcher','LGR'),
  ('Lead Generation','Data Verification Executive','DVE'),
  ('Development','Project Manager','PM'),
  ('Development','Frontend Developer','DEV'),
  ('Development','Backend Developer','DEV'),
  ('Development','Full Stack Developer','DEV'),
  ('Development','UI/UX Designer','UIX'),
  ('Development','QA Tester','QA'),
  ('AI Automation','AI Automation Manager','AIM'),
  ('AI Automation','n8n Automation Developer','AIA'),
  ('AI Automation','AI Agent Developer','AIA'),
  ('AI Automation','Prompt Engineer','PE'),
  ('AI Automation','Integration Specialist','INT'),
  ('Digital Marketing','Marketing Manager','MM'),
  ('Digital Marketing','Social Media Manager','SMM'),
  ('Digital Marketing','Content Writer','CW'),
  ('Digital Marketing','Graphic Designer','GD'),
  ('Digital Marketing','SEO Executive','SEO'),
  ('Customer Support','Support Manager','SUP'),
  ('Customer Support','Customer Support Executive','CSE'),
  ('Customer Support','Technical Support Executive','TSE'),
  ('Operations','Operations Head','OPS')
) as x(department_name, title, prefix) on x.department_name = d.name
on conflict (department_id, title) do update set prefix = excluded.prefix;

insert into workforce.shifts (name, start_time, end_time, grace_minutes, half_day_threshold_minutes, min_hours, overtime_threshold_minutes) values
  ('General Shift','09:30','18:30',15,240,8,480),
  ('Developer Shift','10:00','19:00',15,240,8,480),
  ('Sales Shift','09:30','18:30',10,240,8,480)
on conflict (name) do update set start_time = excluded.start_time, end_time = excluded.end_time, grace_minutes = excluded.grace_minutes;

insert into workforce.leave_types (name, default_days, requires_attachment, is_paid) values
  ('Casual Leave',8,false,true),
  ('Sick Leave',6,true,true),
  ('Paid Leave',12,false,true),
  ('Unpaid Leave',0,false,false),
  ('Emergency Leave',3,false,true),
  ('Half Day',0,false,true),
  ('Work From Home',0,false,true),
  ('Compensatory Off',0,false,true)
on conflict (name) do update set default_days = excluded.default_days, requires_attachment = excluded.requires_attachment, is_paid = excluded.is_paid;

insert into workforce.company_settings ("group", key, value, description) values
  ('Company','company_name','"ITCYBER TECHNOLOGIES PVT LTD"'::jsonb,'Official company name'),
  ('Company','product_name','"ITCYBER Workforce OS"'::jsonb,'Application name'),
  ('Attendance','office_start_time','"09:30"'::jsonb,'Default office start time'),
  ('Attendance','office_end_time','"18:30"'::jsonb,'Default office end time'),
  ('Attendance','grace_period_minutes','15'::jsonb,'Late grace period'),
  ('Attendance','minimum_work_hours','8'::jsonb,'Minimum daily work hours'),
  ('Attendance','overtime_threshold_minutes','480'::jsonb,'Overtime threshold'),
  ('Regional','timezone','"Asia/Kolkata"'::jsonb,'Company timezone'),
  ('Regional','currency','"INR"'::jsonb,'Default currency'),
  ('Security','session_timeout_minutes','480'::jsonb,'Application session timeout')
on conflict (key) do update set value = excluded.value, description = excluded.description;

insert into workforce.integrations (name, type, status, config) values
  ('Supabase','Database, Auth, Storage and Realtime','Connected','{}'::jsonb),
  ('Netlify','Frontend Deployment','Ready to configure','{}'::jsonb),
  ('GitHub','Source Control','Ready to configure','{}'::jsonb),
  ('WhatsApp','Future Notification Channel','Planned','{}'::jsonb),
  ('Email','Future Notification Channel','Planned','{}'::jsonb)
on conflict (name) do update set type = excluded.type, status = excluded.status;

insert into workforce.holidays (name, date, type) values
  ('Independence Day','2026-08-15','National Holiday'),
  ('Gandhi Jayanti','2026-10-02','National Holiday'),
  ('Diwali','2026-11-08','Company Holiday')
on conflict (date, department_id) do nothing;

insert into workforce.report_templates (department_id, name, fields)
select d.id, d.name || ' Daily Report', x.fields
from workforce.departments d
join (values
  ('Sales','[{"key":"leads_contacted","label":"Leads contacted","type":"number"},{"key":"calls_completed","label":"Calls completed","type":"number"},{"key":"whatsapp_messages_sent","label":"WhatsApp messages sent","type":"number"},{"key":"proposals_shared","label":"Proposals shared","type":"number"},{"key":"meetings_booked","label":"Meetings booked","type":"number"},{"key":"clients_closed","label":"Clients closed","type":"number"},{"key":"revenue_closed","label":"Revenue closed","type":"number"}]'::jsonb),
  ('Lead Generation','[{"key":"businesses_researched","label":"Businesses researched","type":"number"},{"key":"leads_collected","label":"Leads collected","type":"number"},{"key":"qualified_leads","label":"Qualified leads","type":"number"},{"key":"duplicate_leads","label":"Duplicate leads","type":"number"},{"key":"no_website_businesses","label":"No-website businesses","type":"number"}]'::jsonb),
  ('Development','[{"key":"module_worked_on","label":"Module worked on","type":"text"},{"key":"feature_developed","label":"Feature developed","type":"text"},{"key":"bugs_fixed","label":"Bugs fixed","type":"number"},{"key":"git_commit_link","label":"Git commit link","type":"url"},{"key":"deployment_link","label":"Deployment link","type":"url"}]'::jsonb),
  ('AI Automation','[{"key":"workflow_name","label":"Workflow name","type":"text"},{"key":"nodes_added","label":"Nodes added","type":"number"},{"key":"integrations_configured","label":"Integrations configured","type":"number"},{"key":"errors_resolved","label":"Errors resolved","type":"number"},{"key":"workflow_json_uploaded","label":"Workflow JSON uploaded","type":"boolean"}]'::jsonb),
  ('Digital Marketing','[{"key":"content_created","label":"Content created","type":"number"},{"key":"posts_published","label":"Posts published","type":"number"},{"key":"reach","label":"Reach","type":"number"},{"key":"engagement","label":"Engagement","type":"number"},{"key":"leads_received","label":"Leads received","type":"number"}]'::jsonb)
) as x(department_name, fields) on x.department_name = d.name
on conflict (department_id, name) do update set fields = excluded.fields;
