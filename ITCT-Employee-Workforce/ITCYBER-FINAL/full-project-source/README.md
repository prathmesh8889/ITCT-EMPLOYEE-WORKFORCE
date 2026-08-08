# ITCYBER Workforce OS — HTML, CSS and JavaScript

This project is a complete vanilla frontend recreation of the uploaded React/Vite application.

## Removed

- React and React DOM
- TypeScript and TSX
- Vite and build commands
- React Router
- TanStack Query/Table
- Tailwind CSS
- npm dependencies

## Included

- Pure HTML5, CSS3 and modern JavaScript
- Hash-based single-page routing
- Responsive desktop sidebar and mobile bottom navigation
- Light/dark mode
- Supabase email/password authentication through REST APIs
- Employee-ID login through the `resolve-employee-login` Edge Function
- Detailed Edge Function error messages instead of the generic non-2xx popup
- Separate profile lookups to avoid PostgREST `PGRST201` relationship ambiguity
- Dashboard, attendance, tasks, reports, projects, leave, performance, announcements and notifications
- Manager, HR and super-admin modules
- CRUD forms and CSV exports
- Existing Supabase SQL/setup folder
- Vercel and Netlify configuration

## Run locally

### Windows

Double-click `start.bat`, then open:

`http://localhost:8000`

Or run:

```powershell
python -m http.server 8000
```

Do not open `index.html` directly with `file://`; use the local server so browser modules and Supabase requests work correctly.

## Supabase configuration

Open:

`assets/js/config.js`

Current project values were copied from the uploaded `.env.production` file. Only the public publishable key is included. Never add a service-role key to browser code.

```js
SUPABASE_URL: 'https://YOUR_PROJECT.supabase.co'
SUPABASE_PUBLISHABLE_KEY: 'YOUR_PUBLIC_PUBLISHABLE_KEY'
SUPABASE_SCHEMA: 'workforce'
DEMO_MODE: false
EDGE_LOGIN_FUNCTION: 'resolve-employee-login'
```

## Fix for the Edge Function popup

The vanilla login code reads and displays the real response body/status from the Edge Function. It also attempts a safe email lookup fallback when RLS allows it. If employee-ID login still fails, users can sign in using their company email while the Edge Function is fixed/deployed.

## Fix for PGRST201

The app does not use an ambiguous nested PostgREST relationship query for the employee profile. It loads:

1. Employee row
2. Department
3. Designation
4. Role
5. Role permissions

as separate requests and combines them in JavaScript.

## Deploy on Vercel

1. Extract the ZIP.
2. Import the folder into a GitHub repository or upload it to Vercel.
3. Framework preset: **Other**.
4. Build command: leave empty.
5. Output directory: `.`
6. Deploy.

The application uses hash routes such as `#/dashboard`, so page refreshes do not require server rewrites.

## Security

- Enable RLS for every table in the `workforce` schema.
- The publishable key may be public; a service-role key must never be public.
- Create Supabase Auth users securely from the dashboard or a server-side admin function.
- Link each Auth UUID to `employees.auth_user_id`.

## Client Privacy / Vercel Hardening (2026-08-07)

This package includes `supabase/migrations/20260807125500_client_privacy_hardening.sql` (also copied to `supabase/setup/05_CLIENT_PRIVACY_PATCH.sql`). Run it after the base database setup.

Key behavior:
- A normal employee can read only projects explicitly assigned to that employee (plus projects where they are the project manager/member).
- HR/Super Admin retain oversight across employee records and projects.
- Private Messages are row-level protected: the recipient sees their own incoming messages; the sender/admin can audit sent messages.
- Admin employee creation uses the `admin-create-employee` Edge Function. The browser never receives a secret/service-role key and no Auth UUID needs to be copied manually.
- Employee ID can be left blank when creating a new employee; the Edge Function generates one from the designation prefix.
- Attendance uses the browser's local calendar date and the live clock no longer stops after one hour.
- Desktop top navigation is fixed while content scrolls.

### Required Edge Functions
Deploy at minimum:
- `admin-create-employee`
- `resolve-employee-login`

Supabase Edge Functions automatically provide project environment variables in hosted Supabase. Never place a secret/service-role key in `assets/js/config.js` or Vercel public environment variables.

### Vercel
This is a static HTML/CSS/JavaScript app with no build command. Import the folder into Vercel and deploy. `vercel.json` is included. If you change Supabase project credentials, update only the public Project URL and Publishable key in `assets/js/config.js`.


---

## Secure Messaging Update (2026-08-08)

Private messaging was rebuilt end-to-end. Full details in **`MESSAGING_SETUP.md`**.

### Required step

Run `supabase/setup/06_SECURE_MESSAGING.sql` in the Supabase SQL editor, after
`05_CLIENT_PRIVACY_PATCH.sql`. Without it the Messages page runs in a reduced
fallback mode and shows a warning.

### What changed

- **Juniors can now send messages.** The old INSERT policy required HR/admin, so
  a normal employee's message was rejected by the database.
- **Strict two-party privacy.** A message row is readable only by its sender and
  its recipient — enforced by RLS, so it holds even against direct REST calls.
  HR and managers can no longer read conversations they are not part of.
- **Server-decided sender identity** via the `send_private_message` RPC. The
  browser cannot spoof who a message is from.
- **Threaded conversations** with replies, read receipts, unread badges, priority
  levels, archive, search and 15-second live refresh.
- **Safe contact directory** (`list_message_contacts`) so employees can pick a
  recipient without the app exposing phone numbers or addresses.

### Interactivity across the rest of the app

- Every data table is now sortable, filterable and paginated automatically.
- Unread message badges in the sidebar, topbar and mobile navigation.
- A **Message** action on every row of the Employees and Team Directory pages.
- Keyboard shortcuts: `/` search, `d` dashboard, `m` messages, `t` tasks,
  `a` attendance, `n` notifications, `p` profile, `r` reload, `?` show all.
- Messages replaced Reports in the mobile bottom bar.

### Verified

A headless DOM harness signs in and walks all 36 routes: all render with no
runtime errors. The privacy model was checked by signing in as two different
users — a junior's message to HR is not visible to the super admin.


---

## Deployment failing? Use the single-file build

If the deployed site shows a blank **"Loading Workforce OS..."** screen with an
unstyled page and a broken logo, the `assets/` folder did not reach the host.
`index.html` now detects this: after 6 seconds it replaces the spinner with a
diagnostic listing exactly which files returned 404.

### The permanent fix

**`SINGLE-FILE-DEPLOY/`** contains the entire application in one `index.html` —
stylesheet, all four JavaScript modules and the logo are inlined. There is no
`assets/` folder, so there is nothing left to lose in an upload.

```
SINGLE-FILE-DEPLOY/
  index.html    <- the whole app (~358 KB)
  vercel.json   <- security headers, no rewrites
  README.txt
```

Drag that folder onto Vercel. Framework Preset **Other**, Build Command empty,
Output Directory `.`. It also runs by double-clicking `index.html` locally —
no web server required, because nothing external is fetched.

Verified: boots and passes all 36 routes with no `assets/` directory present.

### Rebuilding it

`build-standalone.mjs` regenerates the file from the sources in `assets/`:

```bash
node build-standalone.mjs
```

The build refuses to write if any `assets/` path survives inlining, if an
`import`/`export` statement is left over, or if a required function is missing
from the bundle.

Both builds stay in the ZIP. Use the normal multi-file version if your host
serves folders correctly; use the single-file version if it does not.
