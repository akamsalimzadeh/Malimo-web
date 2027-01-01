# Malimo Platform Architecture

This document covers the platform work defined in `MALIMO_PLATFORM_SPEC.md`:
shared Supabase identity, guest and registered storage rules, guest-to-cloud
migration, cloud-first sync, the website and admin dashboard, and the
inactivity policy.

Status: all safe implementation work is in place in both repositories.
Production account deletion, real SMS sending, paid plans and deployment need
your approval and account access (see section 9 and 10).

Repositories stay separate:

- Mobile: `malimo-app` (Expo / React Native)
- Web, database, Edge Functions: `malimo-web` (Next.js + Supabase)

Data contract version 1 lives in both repositories:
`malimo-app/src/entries.ts` and `malimo-web/lib/entries.ts`. Database RPC
payloads use the same camelCase keys (`installments`, `home`, `shopExpense`,
`shopRent`, `homeRent`, `gas`, `water`, `electricity`, `profit`, `external`).

## 1. Feature inventory and guest storage structure

Existing mobile features kept unchanged:

- Daily record form with Persian (Jalali) date picker.
- Fields: installments (list), home expenses (list), shop expenses (name,
  quantity, unit price, computed amount), shop and home rent, gas/water/
  electricity bills, profit items (customer family, included flag, products
  with name/quantity/unit price), money from outside the income source.
- Daily table for today, past days menu, period grouping (day/week/month/year).
- Summary cards (today net profit, today business profit) and total strip.
- Trend chart with four periods.
- Seven-range PDF report (today, this week, last week, this month, last month,
  this year, last year) with print/share on the device.
- Domain wording «کسب و کار».

Guest storage (unchanged):

- AsyncStorage key `@modiriat_khoshkshuyi/records-v1`.
- JSON array of entries with fields `date` (ISO date), `installments[]`,
  `home[]`, `shopExpense[{amount,name,unitPrice,quantity}]`, `shopRent`,
  `homeRent`, `gas`, `water`, `electricity`, `profit[{amount,customerFamily,included,products[{name,quantity,unitPrice}]}]`, `external`.
- Amounts are non-negative safe integers in tomans. The existing parser is
  kept and mirrored in `malimo-app/src/entries.ts` for migration validation.

## 2. Guest mode vs registered mode

| Rule | Guest (mobile only) | Registered (mobile and web) |
| --- | --- | --- |
| Storage | AsyncStorage key above | Supabase PostgreSQL only |
| Works offline | Yes | No; reads and writes need the network |
| Local cache | Local records | In-memory only; cleared on logout, account switch and app/session end |
| Auth | None | Supabase Auth: Google OAuth or phone OTP through SMS.ir |
| Session secrets | None | Expo SecureStore (chunked) on mobile; httpOnly cookies via `@supabase/ssr` on web |

Rules enforced in code:

- On mobile start, a valid session (`getClaims` verifies the JWT signature)
  skips the entry screen. Otherwise the entry screen shows Google, phone, and
  guest options.
- Choosing guest shows a warning that guest data is on this device only and
  cannot be restored after loss, data clear or uninstall. The user must
  confirm or go back.
- Registered mode never writes financial records to AsyncStorage, SQLite or
  files. The mobile app keeps them in React state only.
- When offline, registered mode shows an offline banner and blocks save and
  delete with a clear message. It never falls back to guest mode. Unsent form
  input stays in memory while the form is open.
- Logout clears in-memory entries (the screen unmounts), signs out and
  returns to the entry screen.
- The web dashboard shows records from Supabase only and shows an offline
  state when the browser is offline.

## 3. Database schema and security (`supabase/migrations`)

Migrations:

1. `20270101000100_schema.sql`
2. `20270101000200_functions.sql`

Tables (all in `public`, all with RLS enabled):

- `profiles`: one row per Auth user. `last_activity_at` (server trusted),
  `lifecycle_state` (`active`, `warning_sent`, `deletion_pending`,
  `deletion_cancelled`), `warning_sent_at`, `scheduled_deletion_at`,
  `suspended_at`. Created by trigger `on_auth_user_created`.
- `admin_users`: admin allow-list (`user_id`). Managed only with the service
  role. Clients can only read their own row.
- `entries`: one row per user per date, unique `(user_id, entry_date)`,
  `version` for optimistic concurrency, bigint toman columns with check
  constraints `0..9007199254740991` (JS safe integer).
- `entry_installments`, `entry_home_expenses`: ordered amounts.
- `shop_expense_items`: name, unit price, quantity, stored amount.
- `profit_items`, `profit_products`: customer, included flag, ordered
  products. Profit item total is computed as sum of products.
- `account_events`: lifecycle/notification log (no OTPs, no financial data;
  `user_id` has no foreign key so it survives deletion).
- `admin_audit_logs`: admin action log.
- `sms_delivery_logs`: masked phone, purpose, status, provider status code.

RLS and grants:

- `authenticated` has `SELECT` only on its own rows. `anon` has no access.
- No client write grants on tables. All writes go through RPC functions.
- `public.save_entry(p_date, p_payload, p_expected_version)` builds the save
  atomically in `private.apply_entry` (security definer with `auth.uid()`
  check). A mismatched `p_expected_version` raises `version_conflict`, so a
  concurrent edit is never silently overwritten.
- `public.delete_entry(p_entry_date, p_expected_version)` deletes one own day.
- `public.migrate_guest_entries(p_entries, p_mode)` accepts `missing_only`
  (default, adds dates not in the cloud) or `replace_all`. It is idempotent
  because of the unique `(user_id, entry_date)` constraint, and returns
  `received`, `migrated`, `skipped`, `cloudCount`.
- `public.touch_activity()` updates `last_activity_at` with the server clock,
  throttled to once per 5 minutes. It uses `auth.uid()` only and cannot set a
  future time. If the account is in `warning_sent` or `deletion_pending`, it
  resets the state to `active`, clears the deletion schedule and records a
  `deletion_cancelled` event.
- Private helpers live in the non-exposed `private` schema with `EXECUTE`
  revoked from `public`/`anon`.
- Realtime publishes `public.entries`; clients subscribe with a `user_id`
  filter and refetch authoritative rows after any event. `entries` uses
  `replica identity full` so deletes respect RLS.

Typed definitions: `malimo-web/lib/database.types.ts` (kept in sync by hand
for now; regenerate with the Supabase CLI after connecting a project).

## 4. Authentication plan (Google + phone OTP)

Supabase Auth is the only identity provider. Both clients use the same
Supabase project.

### Mobile

- Packages: `@supabase/supabase-js`, `expo-secure-store`,
  `expo-web-browser`, `expo-linking`, `expo-network`,
  `react-native-get-random-values`, `react-native-url-polyfill`.
- Session storage: `malimo-app/src/secureStore.ts` stores the Supabase session
  in Expo SecureStore, split into 1800-character chunks with a count key.
- OAuth flow: `signInWithOAuth` (PKCE, `skipBrowserRedirect`) then
  `WebBrowser.openAuthSessionAsync` with
  `Linking.createURL('auth-callback')` (`malimo://auth-callback`), then
  `exchangeCodeForSession`. Account linking uses `linkIdentity`.
- Phone flow: normalize Iranian numbers to `+989xxxxxxxxx`
  (`src/phone.ts`), `signInWithOtp`, then `verifyOtp` with type `sms`; resend
  button has a 60 second cooldown. Phone linking uses `updateUser({ phone })`
  plus `verifyOtp` with type `phone_change`.
- Session restore uses `getClaims()` to verify the signature, then `getUser()`.

### Web

- `@supabase/ssr` clients in `lib/supabase/client.ts` (browser) and
  `lib/supabase/server.ts` (server). Sessions stay in cookies.
- `proxy.ts` calls `lib/supabase/proxy.ts` (`updateSession`) and uses
  `supabase.auth.getClaims()` to refresh sessions and guard `/dashboard` and
  `/admin`.
- OAuth starts in `components/LoginForm.tsx` with
  `redirectTo = <site>/auth/callback?next=...`; `app/auth/callback/route.ts`
  exchanges the code and redirects to a safe relative path.
- Phone OTP uses the same `signInWithOtp` / `verifyOtp` calls from the browser.
- Sign out: `POST /auth/signout`.

### Google and phone identity linking

- Signed-in users can open «حساب کاربری و اتصال روش‌های ورود» in the mobile
  menu to add Google or a verified phone to the same Supabase user.
- Accounts are never merged because an email or phone looks similar.
- If a provider identity already belongs to another user, Supabase returns an
  identity-exists error. The app shows a safe message and does not merge.
  Safe recovery procedure (manual, with user verification):
  1. Ask the user to sign in with the method that owns the cloud data.
  2. Verify ownership of both channels (reply from the verified email, OTP to
     the verified phone) through a support process.
  3. Export the cloud data (JSON) from the account that will be kept.
  4. Ask the user to confirm in writing which account stays.
  5. Only then apply `migrate_guest_entries`-style import or a manual copy in
     a non-production project first, then delete the empty duplicate.
  No automatic merge exists in the code.

## 5. SMS.ir OTP integration (server side only)

- Supabase Auth generates and verifies OTPs. The Send SMS Hook calls the Edge
  Function `supabase/functions/send-sms-hook/index.ts`.
- The hook verifies the Standard Webhooks signature with
  `SEND_SMS_HOOK_SECRET`, accepts `{ user, sms: { otp } }`, normalizes the
  phone, calls SMS.ir Verify and succeeds only when the response body reports
  success (`status === 1`), not on HTTP 200 alone. Errors return
  `{ error: { http_code, message } }`.
- Secrets live only in Supabase Edge Function secrets:
  `SEND_SMS_HOOK_SECRET`, `SMSIR_API_KEY`, `SMSIR_OTP_TEMPLATE_ID`,
  `SMSIR_OTP_PARAMETER_NAME`, optional `SMSIR_VERIFY_ENDPOINT`.
- Only masked phone, purpose, status and provider code are logged in
  `sms_delivery_logs`. OTP codes are never logged.
- Resend cooldown (60s) and OTP expiry are enforced by Supabase Auth. The
  project's built-in SMS rate limits (for example 30 per hour) still apply and
  must be checked in the dashboard.

### Blocked: SMS.ir panel inspection

The specification requires reading your SMS.ir panel pages (Programmers →
API Usage Guide → Introduction and Send Verify) before enabling the hook. I
could not access your authenticated SMS.ir panel in this session. Before
enabling real SMS, please confirm from your panel:

1. Production Verify endpoint and HTTP method.
2. Header name for the API key (`x-api-key` is the default in the code).
3. Request body fields (the code sends `mobile`, `templateId`,
   `parameters`).
4. The template ID and the parameter name for the OTP code (for example
   `CODE`; set `SMSIR_OTP_PARAMETER_NAME`).
5. Mobile format accepted by Verify (the code sends `9121234567`).
6. Success response schema (`status === 1` is the current check).
7. Error codes and sandbox/test method.

If any value differs, set the function secrets accordingly; if the body or
endpoint differs, tell me the exact fields from your panel and I will adjust
`_shared/smsir.ts`.

## 6. Guest-to-cloud migration

Implemented in `malimo-app/src/MigrationGate.tsx`:

1. After a successful sign-in, the app reads and validates guest records with
   `parseGuestEntries` (same rules as the app's parser). Invalid data is not
   uploaded and is not deleted.
2. The user sees counts (device days, cloud days) and confirms.
3. If the cloud account already has records, the user chooses:
   - «فقط روزهای جدید دستگاه اضافه شوند» (`missing_only`, default).
   - «روزهای هم‌تاریخ با اطلاعات دستگاه جایگزین شوند» (`replace_all`) with a
     second warning and explicit confirmation.
   - «فعلاً انتقال نده» — continue with cloud data only; guest data stays
     untouched in the guest namespace and is not shown in registered mode.
4. The app calls `migrate_guest_entries`, checks that returned counts match
   (`received`, `migrated`, `skipped`), refetches cloud entries, and compares
   each uploaded day's payload with the device payload.
5. Only after verification does the app remove the guest AsyncStorage key.
6. Any failure keeps guest data intact and offers a retry.

The same `migrate_guest_entries` RPC and JSON shape can import a validated
guest backup from the web admin tooling later.

Cross-client: registering on the web and signing in on mobile (or the reverse)
loads the same rows because both clients use the same Supabase user ID and
schema.

## 7. Cloud-first sync and realtime

- Mobile (`src/cloud.ts` + `App.tsx`): loads entries with a nested select,
  subscribes to `postgres_changes` on `entries` filtered by `user_id`, and
  refetches on every event, on app foreground (`AppState`) and every 30
  seconds as a fallback. `touch_activity` runs on start and foreground.
- Web (`components/DashboardClient.tsx`): loads from Supabase, subscribes to
  the same channel, refetches on events, `visibilitychange`, `online` events
  and manual refresh.
- Saves are optimistic with rollback. The write sends the known `version`; a
  server `version_conflict` rolls back the UI, reloads authoritative rows and
  tells the user how to retry deliberately.
- Timezone-safe: `entry_date` is a date, amounts are bigint, timestamps UTC.

## 8. Website and admin dashboard

Pages:

- `/` landing page (Persian, RTL, exact palette `#1E63E9`, `#627182`,
  `#1B2B3A`, `#FFFFFF`, `#212121`, `#0D47A1`).
- `/login` Google + phone OTP sign-in and sign-up, policy notice.
- `/auth/callback`, `/auth/signout` route handlers.
- `/dashboard` authenticated user area: today summary, trend chart, daily and
  grouped tables, entry form (all mobile fields), delete day, print report for
  the seven ranges (browser print/PDF), realtime sync, offline state, logout.
- `/admin` protected admin dashboard (see below).

Admin dashboard:

- Server-side authorization: `app/admin/page.tsx` checks `getClaims()` and the
  caller's row in `admin_users`; `app/admin/actions.ts` repeats the check in
  every server action.
- Uses the service-role client only on the server (`lib/supabase/admin.ts`,
  `SUPABASE_SERVICE_ROLE_KEY`, never `NEXT_PUBLIC_`).
- Shows account metadata only: email/phone, providers, created date, last
  activity, lifecycle state, warning time, scheduled deletion, suspended
  state, metrics, lifecycle events, SMS delivery status, admin audit log.
  It never queries `entries` or child financial tables.
- Actions: suspend (Auth ban + `suspended_at` + audit), reactivate (unban +
  clear `suspended_at` + audit), delete account (Auth admin delete, cascades
  profile and all financial rows, audit). Admin accounts and the caller's own
  account are protected. Delete needs a checkbox confirmation in a dialog.
- Suspended users see a block page in the dashboard; mobile RPCs raise
  `account_suspended` for suspended accounts once the token is used after
  ban. Note: existing access tokens stay valid until their normal JWT expiry
  (default 1 hour); ban blocks refresh tokens and new sign-ins.

Feature parity checklist: `docs/FEATURE_PARITY.md`.

## 9. Inactivity policy (day 15 warning, day 30 deletion) — NOT ENABLED

Implemented in `supabase/functions/account-lifecycle/index.ts` and gated:

- Default mode is dry-run. `ACCOUNT_WARNINGS_ENABLED=true` enables warnings;
  `ACCOUNT_DELETION_ENABLED=true` plus
  `LIFECYCLE_DELETION_CONFIRM=I_UNDERSTAND_ACCOUNT_DELETION_IS_IRREVERSIBLE`
  enables deletions. Both are off by default.
- Activity: trusted `profiles.last_activity_at`, updated by `touch_activity`
  (server clock, 5-minute throttle, cannot be set by arbitrary client
  updates). Every valid dashboard load and mobile session start/foreground
  calls it.
- Timeline: at 15 days without activity, one warning is sent with the exact
  scheduled deletion date (`last_activity_at + 30 days`, UTC) and how to stop
  it. At 30 days, the account may be deleted.
- Channels: SMS.ir for verified phones (`SMSIR_WARNING_TEMPLATE_ID`,
  `SMSIR_WARNING_DATE_PARAMETER_NAME`); email only through the optional
  Resend provider (`RESEND_API_KEY`, `LIFECYCLE_FROM_EMAIL`). If no verified
  channel or template is configured, the job records a `warning_failed`
  event and does NOT mark the account warned or delete it.
- Reactivation: signing in after the warning calls `touch_activity`, which
  resets state to `active`, clears `scheduled_deletion_at`, cancels the
  deletion and records `deletion_cancelled`. A sent SMS or email cannot be
  recalled.
- Idempotency: warning state transition is a conditional update from
  `active`; deletion claims the row by conditional update to
  `deletion_pending` after re-checking `last_activity_at` before calling
  `auth.admin.deleteUser`. Retries cannot double-warn or double-delete.
- Protected accounts: `admin_users` rows and `LIFECYCLE_PROTECTED_USER_IDS`
  are skipped.

Deletion scope (for your explicit approval before production):

- Auth user, `profiles` row, all `entries` and child rows (installments, home
  expenses, shop expense items, profit items, profit products), audit/lifecycle
  event rows are kept as minimal logs (no financial data). No uploaded files
  exist in this product; Supabase Storage is unused.
- Before deletion, users can export: mobile report PDFs; web print/PDF; a
  JSON export can be added if you want one (ask before enabling deletion).

Cron setup (only after you approve the policy and test in non-production):

1. Deploy functions: `supabase functions deploy send-sms-hook account-lifecycle`.
2. Set secrets: `supabase secrets set LIFECYCLE_CRON_SECRET=...` (random
   value), plus the SMS.ir/Resend secrets above.
3. Enable pg_cron + pg_net in the dashboard (Database → Extensions), then run
   this SQL once (replace placeholders):

   ```sql
   select vault.create_secret('https://YOUR-PROJECT-REF.supabase.co', 'malimo_project_url');
   select vault.create_secret('YOUR_CRON_SECRET', 'malimo_cron_secret');
   select cron.schedule(
     'malimo-account-lifecycle',
     '15 2 * * *',
     $$
       select net.http_post(
         url := (select decrypted_secret from vault.decrypted_secrets where name = 'malimo_project_url') || '/functions/v1/account-lifecycle',
         headers := jsonb_build_object(
           'Content-Type', 'application/json',
           'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'malimo_cron_secret')
         ),
         body := '{}'::jsonb
       );
     $$
   );
   ```

4. Test in a non-production project with short intervals before enabling the
   flags in production. Do not enable deletion until you approve this policy.

## 10. Setup checklist and what I need from you

Accounts and manual actions needed (in order):

1. **Supabase project**: create a project (or connect one). Send me the
   project URL and publishable key, or set them yourself:
   - `malimo-web/.env.local` and Vercel: `NEXT_PUBLIC_SUPABASE_URL`,
     `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
     (server only).
   - `malimo-app/.env` and EAS environment: `EXPO_PUBLIC_SUPABASE_URL`,
     `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - Run the two migrations (SQL Editor or `supabase db push`).
   - Create your admin account (sign in once), then insert its user id into
     `admin_users` in the SQL Editor with the service role.
2. **SMS.ir panel**: confirm the Verify details listed in section 5; create an
   OTP template and (for lifecycle warnings) a warning template; set
   `SMSIR_API_KEY`, `SMSIR_OTP_TEMPLATE_ID`,
   `SMSIR_OTP_PARAMETER_NAME` as Edge Function secrets.
3. **Send SMS Hook**: Supabase Dashboard → Authentication → Hooks → Send SMS
   → HTTPS URL
   `https://YOUR-PROJECT-REF.supabase.co/functions/v1/send-sms-hook`, enable
   it, and set `SEND_SMS_HOOK_SECRET` from the dashboard value. Deploy the
   function first. `supabase/config.toml` sets `verify_jwt = false` for it.
4. **Google Cloud OAuth** (click-by-click):
   a. console.cloud.google.com → create/select a project.
   b. APIs & Services → OAuth consent screen: External (or Internal), app name
      «مالیمو», support email, developer email, add scopes `email`, `profile`,
      `openid`; publish when ready.
   c. Credentials → Create credentials → OAuth client ID → Web application.
   d. Authorized JavaScript origins: `https://YOUR-WEB-DOMAIN` and
      `http://localhost:3000` for local testing.
   e. Authorized redirect URI: copy the callback URL shown in Supabase
      Dashboard → Authentication → Providers → Google
      (`https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`).
   f. Copy the Client ID and Client Secret into Supabase Dashboard →
      Authentication → Providers → Google (do not send them in chat).
   g. Supabase Dashboard → Authentication → URL Configuration:
      Site URL = your web domain; Redirect URLs add
      `https://YOUR-WEB-DOMAIN/auth/callback`, `http://localhost:3000/auth/callback`,
      `malimo://auth-callback`, and for Expo Go testing the
      `exp://…/--/auth-callback` URL shown by `Linking.createURL`.
   h. Android additional OAuth client (only if Google requires it for your
      signing SHA-1): package `com.modiriatkhoshkshuyi.app`.
5. **Vercel**: connect the `malimo-web` GitHub repository, add the three
   environment variables above, deploy. Vercel hosts the site only; data stays
   in Supabase.
6. **GitHub push**: `malimo-app` has no remote in this workspace and
   `malimo-web` is not a Git repository yet. Add remotes and authorize push
   when you are ready; I did not commit or push anything.
7. **Approvals**: enabling production deletion (section 9), enabling
   production SMS, and any paid plan upgrade. You also need to set the admin
   account and approve the lifecycle policy text.

## 11. Plan, cost and operations notes

- Vercel Hobby is restricted to personal, non-commercial use. Do not use
  Hobby for a commercial Malimo service; choose Vercel Pro or a compliant
  alternative before commercial launch.
- Supabase Free is for development/prototyping; projects can pause after low
  activity and have resource limits. Free does not include automatic
  database backups. Verify current quotas for Auth SMS limits, Realtime,
  Edge Functions and Cron before launch.
- Backups: use Supabase daily backups on a paid plan, or run `pg_dump`
  regularly to a secure off-site location (document the schedule and restore
  steps). Until then, do not treat the free plan as a backup strategy.
- No paid add-ons or upgrades were purchased or enabled.
- Keep local, staging, and production projects separate. Test migrations and
  RLS on a non-production project first.

## 12. Verification performed and remaining

Performed in this workspace:

- Web: `npx tsc --noEmit`, `npx vitest run` (17 tests), `npx eslint .`,
  `npx next build` all pass.
- Mobile: `npx tsc --noEmit`, `npx expo lint`, `npx jest --ci` (9 tests) all
  pass.
- EAS preview APK build finished for version 1.0.15 (versionCode 16):
  https://expo.dev/accounts/akamdev/projects/modiriat-khoshkshuyi/builds/9bf17ba0-0163-47ba-8a66-5fce7db9bfd7
The build log reports no EAS environment variables for the `preview` profile yet,
so cloud sign-in stays disabled in this APK until `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set in EAS or `.env` before a rebuild.

Not yet possible without a Supabase project and accounts:

- Running migrations, RLS checks with two real users and an anonymous session
  (test plan: `supabase/tests/rls_plan.sql`), typed generation with the
  Supabase CLI.
- Real OAuth, SMS.ir sandbox/production delivery, realtime between two
  devices, lifecycle job dry-run and deletion in a non-production project.
- Web deployment and the admin account bootstrap.
