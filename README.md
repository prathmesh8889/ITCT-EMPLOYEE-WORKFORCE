# ITCYBER Workforce OS

An employee management portal for small companies — attendance, tasks, daily reports, projects, leave, documents, private messaging and HR administration, in one responsive web app.

Built with plain HTML, CSS and JavaScript. No React, no bundler, no build step. The entire front end is a single ES module talking to a Supabase Postgres database over REST.

**Build:** `2026.08.08-FINAL` · **39 pages** · **~4,500 lines** of application code

---

## Why this exists

Most HR tools are either a spreadsheet or a $50-per-seat SaaS. This sits in between: a real database with real access control, deployable as one static file, cheap to run, and readable end to end by one person.

The design principle throughout is that **permissions live in the database, not the browser**. Hiding a button is a courtesy; Postgres row level security is the actual rule. Every restriction described below has been verified against a live PostgreSQL instance by signing in as different roles and attempting the thing that should fail.

---

## Features

### For employees
- **Attendance** — live clock, daily status, full history, correction requests
- **My Tasks** — assigned work with priority, due dates and status
- **Daily Reports** — structured end-of-day reporting with attachments
- **My Projects** — assigned projects with the brief, deadlines, and a personal work timeline (*started* / *submitted*)
- **Leave** — apply, track balances, view history
- **Messages** — private one-to-one threads with read receipts and unread badges
- **Documents & Training** — company policies and learning material, with file upload and download
- **My Profile** — self-service contact details, plus a complete work history

### For managers
- Team directory, team attendance, workload distribution
- Daily report review and leave approvals
- Project creation and assignment

### For HR & admin
- **Employee management** — full records, onboarding and offboarding checklists
- **Clock console** — record attendance for any employee (employees cannot clock themselves)
- **Work Records** — every employee's project record in one sortable, exportable table
- **Experience records** — print-ready service certificates generated from actual project data
- Departments, designations, roles, granular permissions, holidays, shifts, assets
- Audit logs, integrations, system settings
- **System Check** — a live self-diagnostic page that tests the database and reports what is missing

---

## Security model

Five roles: `super_admin`, `hr_admin`, `department_manager`, `team_leader`, `employee`.

Some specific guarantees, all enforced in SQL:

| Rule | How |
|---|---|
| A private message is readable only by its sender and recipient | RLS `SELECT` policy on `private_messages`. Not HR, not managers, not super_admin. |
| Message text cannot be edited after sending | Column-level `UPDATE` grants plus an immutability trigger |
| An employee cannot clock themselves in or out | `attendance_insert` policy admits only HR / admin / `attendance.manage` |
| An employee can edit their own contact details but not their role or salary | `update_my_profile()` — a `SECURITY DEFINER` function with a fixed column allow-list |
| An employee sees only projects assigned to them | RLS `SELECT` policy on `projects` |
| An employee cannot read a colleague's work history | `can_view_work_history()` — self, HR, admin, or `employees.manage` only |
| Sender identity cannot be forged | Every write RPC resolves the actor from `auth.uid()`; the client never supplies it |

Requests are made with the publishable (anon) key. Editing the JavaScript in devtools changes nothing — the database refuses the query.

---

## Tech stack

| Layer | Choice |
|---|---|
| Front end | Vanilla JS (ES modules), CSS custom properties, no framework |
| Data | Supabase Postgres via PostgREST |
| Auth | Supabase Auth (email + password) |
| Files | Supabase Storage, private buckets with signed URLs |
| Logic | Postgres functions (`SECURITY DEFINER`) + 4 Edge Functions |
| Hosting | Any static host — Vercel, Netlify, GitHub Pages, S3 |

---

## Quick start

### 1. Create a Supabase project

Then open **SQL Editor** and run these in order. Each prints a verdict when it finishes, and all are safe to run more than once.

```
supabase/setup/01_FULL_DATABASE_SETUP.sql     schema, RLS, seed data, buckets
supabase/setup/04_LINK_EXISTING_5_USERS.sql   link Auth users to employees
supabase/setup/05_CLIENT_PRIVACY_PATCH.sql    project visibility
supabase/setup/06_SECURE_MESSAGING.sql        private messaging
supabase/setup/08_PROFILE_SELF_SERVICE.sql    profile self-service
supabase/setup/11_ADMIN_ONLY_ATTENDANCE.sql   admin-only clocking
supabase/setup/13_MY_PROJECTS.sql             employee project tracking
supabase/setup/14_WORK_HISTORY.sql            work history + experience records
supabase/setup/15_ALL_WORK_RECORDS.sql        company-wide work records
```

Order matters for the last three: `15` needs `14`, which needs `13`.

Using the Supabase CLI instead? The same schema is in `supabase/migrations/` — run `supabase db push`.

### 2. Create the first admin

`supabase/setup/12_RECREATE_ADMIN.sql` creates a super-admin login and its employee record together. Set the values at the top before running:

```sql
set app.admin_email    = 'you@yourcompany.com';
set app.admin_password = 'ChooseAStrongPassword';
set app.admin_name     = 'Your Name';
set app.admin_code     = 'ITC-ADM-001';
```

It creates rows in **both** `auth.users` and `auth.identities`. A user created without an identity row appears in the dashboard but is rejected at sign-in with *"Invalid login credentials"* — a common and confusing failure.

### 3. Point the app at your project

Edit `assets/js/config.js`:

```js
export const CONFIG = Object.freeze({
  SUPABASE_URL: 'https://YOUR-PROJECT.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'YOUR-ANON-KEY',
  SUPABASE_SCHEMA: 'workforce',
  DEMO_MODE: false
})
```

Also check **Settings → API → Exposed schemas** includes `workforce`. Without it, table reads work but every RPC call fails.

### 4. Run it

```bash
npx serve .          # or: python3 -m http.server
```

Set `DEMO_MODE: true` to run entirely on local sample data with no Supabase project at all — useful for evaluating the UI.

---

## Deployment

### Single file (recommended)

`SINGLE-FILE-DEPLOY/index.html` contains the whole application — CSS, all four JS modules and the logo, inlined. There is no `assets/` folder, so there is nothing to lose in an upload.

Drag that one file onto Vercel. Framework preset **Other**, build command empty, output directory `.`. It also runs by double-clicking it locally, because nothing external is fetched.

Regenerate it after editing anything under `assets/`:

```bash
node build-standalone.mjs
```

The build refuses to write if an `import`/`export` survived inlining, if any `assets/` path leaked through, or if a required function is missing from the bundle.

### Multi-file

Upload the repository root as-is. `index.html` and the `assets/` folder must land at the same level. The boot screen self-diagnoses: if startup fails, after six seconds it replaces the spinner with a list of exactly which files returned 404.

---

## Project structure

```
index.html                  entry point, with a boot watchdog
index-standalone.html       generated single-file build
build-standalone.mjs        the bundler (~120 lines, no dependencies)

assets/
  js/
    app.js                  routing, pages, repository, UI primitives
    messages.js             private messaging module
    config.js               Supabase credentials and build version
    demo-data.js            offline sample dataset
  css/styles.css            design tokens and all component styles

supabase/
  migrations/               versioned schema for the Supabase CLI
  setup/                    the same SQL as numbered, copy-paste files
  functions/                4 Edge Functions
  seed.sql                  departments, designations, roles, permissions
```

Application code is deliberately in a small number of large files. This is a single-maintainer project; navigating four files beats navigating eighty.

---

## Troubleshooting

The app diagnoses itself. Click the build number at the bottom of the sidebar to open **System Check**, which runs live tests against your database and names the exact SQL file still missing.

For database-level problems, three scripts report and repair:

| Script | Use when |
|---|---|
| `10_FIX_LOGIN.sql` | *"Invalid login credentials"*. Reports whether the login exists, is unconfirmed, or is unlinked. Repairs links by matching email. |
| `09_WHY_IS_RPC_FAILING.sql` | Messages page stuck in fallback mode. Checks whether functions exist and are executable, repairs grants, reloads the API cache. |
| `07_VERIFY_MESSAGING.sql` | Confirms the messaging policies are the strict ones, not an older set. |

Two failure modes worth knowing about:

- **Running `05` after `06`** silently reverts the messaging policies, re-blocking employees from sending. `05` now guards against this, but older copies do not. Re-running `06` fixes it.
- **`workforce` missing from Exposed schemas** breaks RPC calls while leaving table reads working — an unintuitive combination that looks like the SQL never ran.

---

## Development notes

There is no test framework. Verification is done with a headless-DOM harness that signs in, walks all 39 routes and asserts no runtime errors, plus SQL scripts that impersonate each role against a local PostgreSQL instance and attempt the operations that should fail.

Contributions should keep to the existing style: no build step for the front end, permissions enforced in SQL rather than JavaScript, and every new database feature accompanied by a numbered, idempotent setup script that prints its own verdict.

---

## Licence

Choose a licence before making this repository public. Without one, default copyright applies and nobody may legally reuse the code. [MIT](https://choosealicense.com/licenses/mit/) is the usual choice for a project like this.
