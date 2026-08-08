IMPORTANT CLIENT PRIVACY UPDATE (2026-08-07)
After the base setup, run 05_CLIENT_PRIVACY_PATCH.sql before client delivery.

ITCYBER WORKFORCE OS - SUPABASE SETUP ORDER
============================================

TARGET PROJECT REF
tewkazdortmrdwacwsjb

STEP 1 - DATABASE
Supabase Dashboard > SQL Editor > New query.
Open 01_FULL_DATABASE_SETUP.sql, copy everything, paste and Run.
Expected final setup_status: ITCYBER_WORKFORCE_SETUP_OK.

STEP 2 - CREATE AUTH USERS + EMPLOYEE RECORDS
Place 02_CREATE_AND_LINK_8_USERS.mjs in the ITCYBER-Workforce-OS/scripts folder.
Copy .env.admin.example as .env.admin in the project root.
Fill SUPABASE_SERVICE_ROLE_KEY and a strong DEFAULT_TEMP_PASSWORD.
Run from VS Code terminal:

  node --env-file=.env.admin scripts/02_CREATE_AND_LINK_8_USERS.mjs

This creates/updates:
- admin@itcyber.in             ITC-ADM-001  Super Admin
- hr@itcyber.in                ITC-HR-001   HR Admin
- sales.manager@itcyber.in     ITC-SM-001   Department Manager
- sales.lead@itcyber.in        ITC-STL-001  Team Leader
- bde@itcyber.in               ITC-BDE-001  Employee
- dev.manager@itcyber.in       ITC-PM-001   Department Manager
- dev.lead@itcyber.in          ITC-DTL-001  Team Leader
- developer@itcyber.in         ITC-DEV-001  Employee

STEP 3 - VERIFY
Run 03_VERIFY_COMPLETE_SETUP.sql in Supabase SQL Editor.
Expected: 8 Auth users, 8 employees, 5 roles, 9 departments, 2 teams, 4 private buckets.

STEP 4 - FRONTEND
Copy 04_FRONTEND_ENV.example to project root as .env.local.
Paste only the publishable key. Never paste service-role/secret key in VITE_ variables.

SECURITY
- .env.admin must never be committed to GitHub or uploaded to Netlify.
- Change every temporary password after first login.
- Keep all wos-* buckets private.
