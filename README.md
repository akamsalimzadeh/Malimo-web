# Malimo Web

Website, admin dashboard, Supabase database and Edge Functions for Malimo.

- Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4,
  `@supabase/ssr`, Supabase Auth / PostgreSQL / Realtime.
- Mobile app stays in the separate `malimo-app` repository.

## Local development

```sh
npm install
cp .env.example .env.local   # fill in the Supabase values
npm run dev                  # http://127.0.0.1:3000
```

Without Supabase environment values the landing page and login form still
render, and sign-in shows a clear "not configured" notice.

Scripts:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

## Supabase

- Migrations: `supabase/migrations/20270101000100_schema.sql` and
  `20270101000200_functions.sql`.
- Edge Functions: `supabase/functions/send-sms-hook` and
  `supabase/functions/account-lifecycle` (dry-run by default).
- `supabase/config.toml` sets `verify_jwt = false` for both functions because
  they verify their own requests (Standard Webhooks signature, cron secret).

Deploy after connecting a project:

```sh
supabase link --project-ref <ref>
supabase db push
supabase functions deploy send-sms-hook account-lifecycle
```

Admin bootstrap: sign in once with your own account, then insert your Auth
user id into `public.admin_users` in the Supabase SQL Editor (service role).
Never assign admin rights from user-editable metadata.

## Documentation

- `docs/ARCHITECTURE.md`: inventory, guest vs registered modes, schema and
  RLS, auth and identity linking, SMS.ir hook status, migration, sync, admin,
  inactivity policy, setup steps, plans/costs.
- `docs/FEATURE_PARITY.md`: mobile / web / mobile-only checklist.
- `supabase/tests/rls_plan.sql`: RLS test plan for a non-production project.
- `MALIMO_PLATFORM_SPEC.md`: platform requirements.

## Safety notes

- Never commit `.env.local`. `SUPABASE_SERVICE_ROLE_KEY` is server-only.
- SMS.ir API keys and hook secrets belong only in Supabase Edge Function
  secrets.
- Account deletion is disabled by default and needs explicit product-owner
  approval before production use.
