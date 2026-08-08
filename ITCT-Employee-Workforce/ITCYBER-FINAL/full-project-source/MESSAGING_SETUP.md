# Secure Messaging — Setup & Behaviour

## The problem this fixes

In the previous build the messaging module was broken in two opposite directions
at the same time:

| Issue | Old behaviour | New behaviour |
|---|---|---|
| A junior employee sending a message | **Impossible.** The `private_messages_insert` RLS policy required `is_hr_or_admin()`, so the database rejected the insert. The "Send" button was also hidden from non-admins. | Any active employee can message any other active employee. |
| Who can read a message | HR, and anyone holding `employees.manage`, could read **every** private message in the company, including messages that were never addressed to them. | A message row is readable **only** by its sender and its recipient. Nobody else. |
| Who the sender is | The browser sent `sender_employee_id` in the request body, so it was spoofable. | The server resolves the sender from the JWT inside a `SECURITY DEFINER` function. The browser cannot claim to be someone else. |
| Recipient notification | Not created — juniors have no INSERT rights on `notifications`. | Created server-side by the same function. |
| Conversations | A flat table of rows. | Threaded conversations with replies, read receipts and unread counts. |

---

## Step 1 — Apply the SQL (required)

Open the Supabase dashboard → **SQL Editor** → paste and run, in this order:

1. `supabase/setup/01_FULL_DATABASE_SETUP.sql` *(only if this is a fresh project)*
2. `supabase/setup/05_CLIENT_PRIVACY_PATCH.sql`
3. `supabase/setup/06_SECURE_MESSAGING.sql`  ← **new**

> **Order matters.** `05` must come before `06`. `05` contains an older, stricter
> set of `private_messages` policies; running it after `06` silently reverted
> juniors to being unable to send. `05` now carries a guard that detects `06`
> and skips its messaging section, so the mistake is no longer possible — but if
> you are working from an older copy of `05`, keep the order above.

File 3 is idempotent. Running it twice is safe.

The same file also exists as a proper migration at
`supabase/migrations/20260808090000_secure_direct_messaging.sql` if you use the
Supabase CLI (`supabase db push`).

### Verify it worked

Run `supabase/setup/07_VERIFY_MESSAGING.sql` in the SQL Editor. It changes
nothing — it only reports. You get 16 PASS/FAIL rows and then a one-line verdict:

```
✅ READY — messaging is correctly installed. Go test it in the app.
```

If any row says FAIL, its `detail` column tells you exactly what is missing.
The two rows that matter most are:

- **"Junior employees CAN send"** — FAIL here means the old HR-only INSERT
  policy is still active and juniors are still blocked.
- **"Only sender + recipient can read"** — FAIL here means HR can still read
  conversations they are not part of.

Both are fixed by re-running `06_SECURE_MESSAGING.sql`, which is safe to run
repeatedly and does not delete existing messages.

---

## Step 2 — Nothing else

The frontend needs no configuration change. Refresh the site and open
**Messages** in the sidebar.

If you have not run the SQL yet, the Messages page still opens but shows an
orange warning and runs in a reduced fallback mode.

---

## How the privacy is enforced

Three independent layers, in order of importance:

**1. Row Level Security (the real one)**

```sql
create policy private_messages_select on workforce.private_messages
for select to authenticated
using (
  recipient_employee_id = app_private.current_employee_id()
  or sender_employee_id = app_private.current_employee_id()
);
```

Postgres applies this to every query, including raw REST calls made with a stolen
publishable key. Someone opening devtools and calling
`/rest/v1/private_messages?select=*` gets back only their own rows. There is no
frontend flag to bypass.

**2. Column-level grants + an immutability trigger**

`authenticated` holds `UPDATE` on only four columns — `is_read`, `read_at`,
`deleted_by_sender`, `deleted_by_recipient`. A trigger additionally rejects any
attempt to alter subject, body, sender, recipient, thread or timestamp, and only
lets the *recipient* flip the read flag. Message history cannot be rewritten.

**3. A `SECURITY DEFINER` send function**

`workforce.send_private_message(...)` is the only sanctioned write path. It:

- resolves the sender from `auth.uid()` — the client never supplies it
- confirms the sender's account is `active` or `on_leave`
- confirms the recipient exists and is active
- rejects self-messages, empty subjects, and bodies over 8000 characters
- reuses the parent thread **only** if the caller is genuinely a party to it
- writes the recipient's notification row

Deletion is blocked entirely (`using (false)`). Users "archive", which sets a
per-side soft-delete flag — your copy disappears, the other person keeps theirs.

### Admin oversight is deliberately OFF

Your requirement was that the message goes only to the person it was addressed
to, so super_admin is **not** granted blanket read access. If company policy
later requires an audit trail, the commented `SUPER_ADMIN_AUDIT` block at the
bottom of `06_SECURE_MESSAGING.sql` shows the exact policy to swap in. Tell your
staff if you enable it — silently reading employee inboxes is a trust problem
and, in several jurisdictions, a legal one.

### The contact directory

A junior cannot `SELECT` from `workforce.employees` — the existing
`can_manage_employee()` policy blocks it, which is why the old recipient
dropdown was empty. Rather than weakening that policy,
`workforce.list_message_contacts()` returns a deliberately minimal card:

> name · employee code · designation · department · role group

No phone number, no home address, no personal email, no date of birth, no salary
reference. Contacts come back grouped as **Admin → HR → Manager → Team**, which
is what powers the "Message Admin" and "Message HR" shortcut buttons.

---

## Using it

- **Sidebar → Messages** — two-pane inbox. Conversation list on the left, thread
  on the right. On phones the list and thread swap full-screen with a back arrow.
- **Quick chips** — "Message Admin" / "Message HR" / "Message Manager" preselect
  the right recipient.
- **Team Directory / Employees → Message** — message any listed colleague directly.
- **Replies** — type in the box at the bottom, `Enter` sends, `Shift+Enter` adds a
  newline. Replies stay in the same thread.
- **Read receipts** — `✓ Sent` becomes `✓✓ Read` when the recipient opens it.
- **Unread badges** — on the sidebar item, the topbar envelope icon, and each
  conversation row.
- **Live refresh** — the open inbox polls every 15 seconds and pauses when the
  browser tab is hidden.

---

## Troubleshooting

**"Could not find the function ... (PGRST202)"**
The SQL has not been applied, or PostgREST has a stale cache. Re-run
`06_SECURE_MESSAGING.sql` — its final line is `notify pgrst, 'reload schema';`.

**Recipient dropdown is empty**
`list_message_contacts()` is missing, or every other employee has an
`account_status` other than `active` / `on_leave`. Check:
`select full_name, account_status from workforce.employees;`

**"No employee profile is linked to this login."**
The Auth user has no matching `employees.auth_user_id`. Run
`supabase/setup/04_LINK_EXISTING_5_USERS.sql`.

**Messages send but no notification appears**
You are probably inserting directly into the table instead of calling the RPC.
Only `send_private_message()` writes the notification row.


---

## Diagnosed issue: `NOT READY` with `juniors_still_blocked = true`

**Symptom.** `07_VERIFY_MESSAGING.sql` reports:

```
table_ok = true, columns_found = 5, functions_found = 6, policies_found = 4
juniors_still_blocked = true
hr_can_read_others   = true
❌ NOT READY
```

**What it means.** The columns and the six RPC functions are present, so `06`
definitely ran. But the policies are the old ones. That specific combination has
exactly one cause: **`05_CLIENT_PRIVACY_PATCH.sql` was run after
`06_SECURE_MESSAGING.sql`.** `05` drops and recreates the four
`private_messages` policies with the old HR-only INSERT rule, while leaving the
new columns and functions untouched.

**Fix.** Run `06_SECURE_MESSAGING.sql` again. It is idempotent, takes a second,
and does not delete any existing messages. Then re-run `07` — the verdict flips
to `✅ READY`.

**Prevention.** `05` now begins its messaging section with:

```sql
if to_regprocedure('workforce.send_private_message(uuid,text,text,uuid,text)') is not null then
  raise notice 'SKIPPING private_messages section: 06 is already applied.';
  return;
end if;
```

So `05` can be re-run at any time without clobbering the messaging policies.
Verified in both orders (`05→06` and `06→05`) against a real PostgreSQL 16
instance; both now end at `✅ READY`.
