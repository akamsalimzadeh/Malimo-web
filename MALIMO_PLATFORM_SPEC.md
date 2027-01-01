# Malimo Platform Requirements — AGENTS.md Addendum

> Recommended use: save this file as `MALIMO_PLATFORM_SPEC.md` in the root of **both** repositories. In each repository's root `AGENTS.md`, add an instruction telling Freebuff to read this specification before any Malimo authentication, database, synchronization, website, or account-lifecycle task. Keep the current mobile Expo/React Native instructions and workflow in the mobile repository's `AGENTS.md`. This specification supersedes older Malimo requirements wherever they conflict with the policies below.

## 1. Product Scope and Repositories

Malimo is a financial-management product with two separate repositories:

- Mobile app: https://github.com/akamsalimzadeh/Malimo
- Web app: https://github.com/akamsalimzadeh/Malimo-web

Keep the repositories separate. Do not create a monorepo or move source code between repositories without my approval. Inspect both repositories and the actual local source code before changing anything. Preserve existing functionality, Git history, package identifiers, signing credentials, and project configuration.

The mobile app is built with Expo / React Native. Inspect its actual Expo SDK, package versions, navigation, data models, and existing AsyncStorage keys before implementation. Continue following all Expo version-documentation, testing, security-audit, and EAS instructions already present in this file.

The web app should use Next.js, React, TypeScript, and Tailwind CSS unless inspection reveals a strong reason to keep another existing stack. Use semantic HTML and accessible CSS. JavaScript is acceptable, but prefer TypeScript for application code and shared data contracts.

## 2. Critical Storage Policy: Guest vs. Registered Users

This policy supersedes any earlier blanket instruction to use Local-First storage for every user.

### Guest mode

- A user may use the mobile app without registering.
- Guest financial/business data is stored locally using the existing AsyncStorage implementation.
- Guest mode must continue to work without an internet connection.
- Clearly warn the user that guest data exists only on that device and cannot be restored if the device is lost, the app data is cleared, or the app is uninstalled.
- Do not create a cloud account or upload guest information until the user chooses to register/sign in and confirms the migration.

### Registered mode

- Once a user is authenticated, Supabase PostgreSQL is the sole persistent source of truth for financial/business records.
- Do not persist authenticated users' financial records in AsyncStorage, SQLite, files, or another durable local database.
- The app may keep data temporarily in application memory or a non-persistent in-memory query cache while the session is active. Clear that cache on logout, account switch, and session invalidation.
- Authentication credentials/session tokens are separate from financial records. Store mobile authentication secrets using an appropriate secure platform storage mechanism, such as Expo SecureStore, after checking the current Expo and Supabase documentation. Do not store them as ordinary financial-data records in AsyncStorage.
- Do not claim that registered mode supports offline creation, editing, or viewing of financial records. Registered mode requires network access for authoritative financial-data operations. Show a clear offline state and preserve unsent form input only in memory where practical; do not silently persist it to disk.
- Do not silently switch a registered user into guest mode when the network is unavailable.
- On logout, remove all in-memory financial data and any temporary user-specific cache before another user can access the app.

If the product owner later asks for offline support for registered users, stop and explain that it conflicts with the cloud-only persistence policy. Propose an explicit alternative (encrypted local database plus sync) and obtain approval before implementing it.

## 3. Authentication: One Shared Supabase Identity

Use Supabase Auth as the single identity provider for both mobile and web. The same Supabase user must be able to access the same Malimo account from either client.

Support these authentication methods on both the mobile app and website:

1. Google OAuth.
2. Phone-number sign-in using a one-time password (OTP) sent through SMS.ir.

Do not implement separate custom user databases or unrelated authentication systems for mobile and web.

### Mobile entry screen

Before a signed-in user enters the app, show an authentication/entry screen with:

- Continue with Google.
- Continue with mobile number (OTP).
- Continue as Guest / Use without registration.

If a valid authenticated session already exists, restore it and proceed without showing the entry screen again. If there is no valid session, show the entry screen.

When the user selects Guest, show a clear confirmation warning explaining that financial data will be stored only on the current device and cannot be recovered after device/data loss. Let the user continue or go back.

### Website authentication

Provide Google and phone OTP sign-in/sign-up on the website. Use the same Supabase project and identity records as the mobile app.

### Google OAuth setup

- Use Supabase Auth's Google OAuth provider.
- Read the current official Supabase and Expo documentation before implementing platform-specific OAuth flows.
- Configure the Google Cloud OAuth consent screen, client IDs, authorized origins, callback URLs, Supabase redirect URLs, and Expo deep links/app scheme as required by the actual project.
- Ask me to connect or configure Google Cloud and Supabase when account access or approval is required. Give exact click-by-click instructions.
- Never ask me to send account passwords or private OAuth secrets in chat. Ask me to add secrets in the appropriate dashboard/environment configuration.
- Test OAuth callback and session restoration separately on Android, iOS, and web where available.

### Google and phone identity linking

A Google identity and a phone identity must not accidentally create two unrelated Malimo accounts for the same person.

- Inspect current Supabase Auth identity-linking behavior and documentation.
- Provide a safe, authenticated account-linking flow so a signed-in user can add another verified sign-in method to the same Supabase user.
- Never merge two accounts solely because an unverified email address or unverified phone number appears to match.
- If the phone and Google identities already belong to different Supabase users, stop and provide a safe account-recovery/merge procedure. Do not merge financial records automatically without verified ownership and explicit user confirmation.

## 4. SMS.ir OTP Integration — Mandatory Account-Panel Inspection

Use SMS.ir as the phone OTP delivery provider, while Supabase Auth remains responsible for generating and verifying OTPs and issuing the authenticated session.

Before coding the integration, attempt to access my authenticated SMS.ir panel using the available browser/account connection:

1. Open SMS.ir and access my account only through its normal authorized login flow.
2. Navigate to **Programmers / برنامه نویسان**.
3. Open **API Usage Guide / راهنمای استفاده از API**.
4. Read the **Introduction / مقدمه** section.
5. Read the **Send Verify / ارسال verify** section in full.
6. Confirm the current production endpoint, HTTP method, headers, request body, template requirements, response schema, error codes, and sandbox/test procedure from the account's actual documentation.

If the panel is inaccessible, login is blocked, or the documentation cannot be read, stop and tell me exactly what is inaccessible. Ask me to open the relevant page or provide sanitized documentation/screenshots. Do not guess API details from memory or third-party snippets.

### Required integration architecture

- First inspect the currently supported Supabase Auth Send SMS Hook documentation and supported hook configuration.
- Prefer Supabase Auth's Send SMS Hook with a server-side Supabase Edge Function/custom SMS adapter that forwards the Supabase-generated OTP to SMS.ir.
- Supabase Auth must verify the OTP using its own `verifyOtp` flow and issue the session. Do not create a second custom OTP database or a separate homemade OTP verification system unless the official Supabase hook architecture proves unsuitable and I approve an alternative.
- Ensure the hook request is authenticated/verified according to the current official Supabase documentation.
- Keep the SMS.ir API key, template ID if sensitive, and all provider credentials on the server side only, using Supabase Function Secrets or Supabase Vault as appropriate.
- Never put SMS.ir credentials in the React Native bundle, browser bundle, public environment variables, Git, logs, screenshots, or `.env.example` values.
- Implement phone normalization, resend cooldown, OTP expiry, rate limits, abuse protection, provider error handling, and safe user-facing error messages.
- Test with SMS.ir sandbox/test credentials if available before sending real paid messages.
- Confirm successful delivery by checking the actual provider response schema; do not treat HTTP 200 alone as proof if the response body indicates failure.
- Do not expose OTP codes in logs or analytics.

If SMS.ir cannot be integrated through the currently supported Supabase hook mechanism, explain the blocker and propose a secure alternative before changing the authentication architecture.

## 5. Guest-to-Cloud Migration and Cross-Client Restoration

Guest information must remain local until the user explicitly chooses registration/sign-in and confirms migration.

When a guest registers or signs in:

1. Read and validate the existing guest AsyncStorage records using the actual current data model.
2. Explain that the records will be uploaded to the user's cloud account.
3. Confirm the user's intent before migration.
4. Upload all supported records to the authenticated user's Supabase account, preserving stable UUIDs where they exist.
5. Make the migration idempotent so retries do not create duplicate records.
6. Compare source and destination counts and verify the migrated content.
7. Do not clear guest AsyncStorage data until the cloud upload and verification have completed successfully.
8. Only after verified migration, clear the guest financial-data namespace and switch the app fully to registered/cloud-only mode.
9. If migration fails or is interrupted, keep all guest data intact and allow a safe retry.

If the user registered first on the website and later signs in on mobile, fetch the authenticated user's cloud records and display them in the app. Do not overwrite them with empty local guest state.

If the user registered first on mobile and later signs in on the website, the website must display the same cloud records. Both clients must use the same Supabase user ID and schema.

If a guest with local data signs into an existing account that already has cloud records, do not blindly replace either side. Show a safe merge decision, preserve IDs, prevent duplicates, and obtain explicit confirmation before any potentially destructive merge.

## 6. Registered-User Synchronization: Cloud-First and Realtime

Because registered financial data is not persisted locally, implement cloud-first data access rather than a persistent offline-first sync queue.

- Supabase PostgreSQL is authoritative for registered users.
- Mobile and web clients read and write the same authorized rows.
- Use Supabase Realtime for active sessions where appropriate.
- After receiving a Realtime event, fetch or validate the authoritative row before updating the UI.
- Reconcile data on app foreground/resume and when a web session becomes active again.
- Use optimistic UI only where safe; roll back the UI and show an actionable error if the server write fails.
- Use database constraints, stable UUIDs, idempotent writes, version checks, and safe conflict handling to prevent duplicates and lost updates.
- Never silently overwrite a concurrent financial edit.
- Clear all in-memory financial data on logout/account switch.
- Show network/loading/error states and a visible synchronization/connection status where useful.

Do not build a persistent local sync queue for registered financial records under this cloud-only policy. A persistent queue would itself store user financial information locally and would violate the requirement.

## 7. Website Stack and Backend Responsibilities

Build the website in the Malimo-web repository:

https://github.com/akamsalimzadeh/Malimo-web

Preferred web stack:

- Next.js (App Router unless the existing project justifies another router).
- React.
- TypeScript preferred for application code and data contracts; JavaScript remains acceptable where needed.
- Tailwind CSS.
- Supabase Auth, PostgreSQL, and Realtime.

Use the current official Supabase SSR approach for Next.js, including cookie-based sessions and separate browser/server clients as appropriate. Do not rely on outdated Supabase Auth Helpers or old Next.js middleware examples without verifying current version-specific docs.

Do not create a separate always-running Node.js server by default. Supabase already provides the managed database, Auth, Data API, Realtime, and Edge Functions. Use Supabase Edge Functions for privileged backend tasks and the SMS hook where appropriate. Use Next.js Route Handlers/server-side code only where a web-specific server operation is genuinely needed. Explain and obtain approval before adding another backend service that increases operational cost or complexity.

Vercel hosts the Next.js web application; it is not the database. Store user data in Supabase, not on the Vercel filesystem or in deployment artifacts.

## 8. Website Features and Admin Dashboard

Build a professional responsive public landing page, registration/login pages, authenticated user area, and user dashboard. Include only features supported by the actual mobile app or explicitly requested by me. Use this exact Malimo color palette consistently:

- Primary blue: `#1E63E9`
- Secondary gray: `#627182`
- Dark navy: `#1B2B3A`
- White: `#FFFFFF`
- Dark neutral: `#212121`
- Deep blue: `#0D47A1`

Use the same product identity across mobile and web while adapting layouts appropriately for each platform.

Create a separate, protected **Admin Dashboard** for the product owner/admin. At minimum it should support:

- View/search user accounts and authentication method/status.
- View account creation date and last authenticated activity.
- View account lifecycle state (active, warning sent, deletion pending, deletion cancelled).
- View scheduled deletion date and notification delivery status.
- View basic usage/operational metrics and failed SMS or cleanup jobs where appropriate.
- Safely suspend/reactivate or delete accounts through privileged server-side operations, with confirmation and an audit log.

Do not expose admin routes or privileged controls to ordinary users. Do not allow users to grant themselves admin status through editable profile/user metadata. Assign admin privileges only through a trusted server-side process, protected role table, or server-managed Supabase `app_metadata`/claims. Enforce authorization on the server and in database policies; hiding a UI button is not security.

By default, admin staff should not be able to browse users' financial transaction details unless I explicitly request that capability and an appropriate lawful purpose and access policy are established. Prefer account/operational metadata only.

## 9. Conditional Mobile-to-Web Feature Parity

When a new feature is added to mobile, evaluate whether it is relevant and technically appropriate for the web version.

- If it is applicable and can be implemented properly on the web, implement the corresponding web feature and keep its business rules, validation, permissions, and data contracts consistent.
- If it is platform-specific, not relevant to web, or cannot be implemented safely/meaningfully in a browser, do not force an equivalent web feature. Document why it remains mobile-only.
- Maintain a feature-parity checklist with `mobile`, `web`, or `mobile-only` status and a brief explanation.
- Do not block a valid mobile-only feature merely because it has no web equivalent.
- Do not claim feature parity until the relevant versions have been tested.

Keep the two repositories separate. Share or synchronize versioned data contracts where practical, without turning the projects into a monorepo unless I approve it.

## 10. Inactivity Policy: Warning at Day 15, Deletion at Day 30

Implement the following account lifecycle policy only after the rules, notification channel, privacy notice, and irreversible deletion behavior have been clearly documented and I explicitly approve enabling it in production.

### Definition of inactivity

- Track a trusted server-side `last_activity_at` for every registered user.
- Activity means an authenticated use of Malimo through either the mobile app or website, such as a successful session restoration/sign-in and meaningful authenticated app/site use.
- Do not rely only on Supabase Auth `last_sign_in_at`; it does not necessarily represent ongoing use of both clients.
- Update activity through a trusted server-side/database mechanism. Do not allow ordinary clients to arbitrarily set a future `last_activity_at` or clear a deletion schedule.
- Avoid excessive heartbeat writes. Throttle activity updates to a reasonable interval and document the exact rule.
- Use UTC timestamps and compare server-side timestamps only.

### Lifecycle timeline

- At 15 consecutive days without authenticated activity, send one polite inactivity warning. This is 15 days before the planned deletion at day 30.
- The warning must state that the account and its associated cloud data are scheduled for deletion after 30 days of inactivity, provide the exact scheduled deletion date, and explain how to prevent deletion by signing in and using Malimo.
- At 30 consecutive days without authenticated activity, delete the account and the user's associated data according to the approved data-retention policy.
- Run the lifecycle check automatically (for example, with Supabase Cron invoking a secured Supabase Edge Function) and verify current plan/feature availability before relying on it.
- Re-check `last_activity_at`, lifecycle status, and account ownership immediately before deletion to avoid a race with a user signing in at the deadline.
- Make warning and deletion jobs idempotent; retries must not send repeated warnings or delete unrelated data.

### Reactivation after warning

- If the user returns and authenticates after the day-15 warning but before deletion, immediately cancel the pending deletion, reset the lifecycle status to active, and clear the in-app/web notification or pending reminder.
- A delivered SMS or email cannot be recalled or erased from the recipient's device. Do not claim otherwise. The system can remove an in-app notification, cancel future messages, and optionally send a short reactivation confirmation.
- If notification delivery fails, retry and record the failure. Do not claim the warning was sent when the provider did not confirm it. Do not delete an account unless the approved notice/grace-period policy has been satisfied.

### Notification channel

- Use a verified contact channel available to the account: SMS.ir for verified phone identities and/or a verified email provider for verified email identities.
- Do not assume every phone-only user has a verified email or every Google user has a usable SMS number.
- Ask me to configure any required SMS.ir templates, email sender/domain, credentials, or notification-provider settings.
- Store message delivery results and timestamps, not OTPs or sensitive message secrets.

### Deletion and safeguards

- Before enabling production deletion, show me the exact deletion scope: Auth user, profiles, business records, financial transactions, categories, customer data, uploaded files, and related records.
- Provide data export before deletion and a clear notice during registration/onboarding explaining the 30-day inactivity policy.
- Never delete admin/system accounts or test accounts unless explicitly configured.
- Use a secure server-side process with least privilege; never expose the Supabase service-role/secret key to either client.
- Use explicit foreign-key/cascade rules or a controlled deletion procedure and test the full cascade in a non-production project first.
- Keep an audit record of lifecycle actions without retaining unnecessary personal or financial data.
- Check applicable privacy, accounting, and data-retention obligations before deleting business financial records. Do not invent legal conclusions. If requirements are unclear, stop and ask me before production activation.
- A production deletion job is a destructive scheduled operation. Do not enable it or run a real deletion until I explicitly approve the final policy and test results.

## 11. Supabase Database and Security Requirements

Use Supabase PostgreSQL as the authoritative database for authenticated users. Inspect the existing mobile data models first and derive the schema from actual features; do not invent unused entities.

- Use version-controlled SQL migrations in the appropriate Supabase migrations directory.
- Never rely on undocumented manual dashboard-only schema changes as the sole source of truth.
- Use UUID primary keys, correct foreign keys, unique constraints, check constraints, indexes, timestamps, and appropriate numeric precision for monetary values.
- Use integer minor currency units or another explicitly justified exact-money representation; do not use JavaScript floating-point arithmetic as the persisted financial source of truth.
- Enable and test RLS on every user-owned table.
- Ensure each authenticated user can access only their authorized business and financial rows.
- Do not trust a `user_id` supplied by the client without enforcing ownership in RLS and/or trusted server logic.
- Never expose `service_role`, secret keys, SMS.ir keys, or admin credentials in mobile/browser code.
- Use the publishable/anonymous key only with correct RLS.
- Test policies using at least two different authenticated users and an unauthenticated session.
- Keep local, staging, and production environments separate where practical. Do not run destructive migrations against production without my approval and a recovery plan.
- Generate and maintain typed database definitions where supported.
- Document backup and restore. Supabase Free does not include automatic database backups; do not treat the free plan as a backup strategy.

## 12. Vercel and Supabase Plan/Cost Checks

Before deployment, verify current official pricing, quotas, terms, and feature availability for the actual accounts.

- Do not state that Vercel Hobby is suitable for a commercial Malimo service. Current Vercel terms restrict Hobby to personal/non-commercial use. If Malimo is offered commercially, explain the requirement and ask me to approve Vercel Pro or a compliant alternative before production deployment.
- Supabase Free is useful for development/prototyping but has resource limits and may pause projects after a period of low activity. Verify current limits, Cron/Edge Function availability, backups, and recovery before relying on it for a service users depend on.
- Do not assume that a small user count guarantees free or uninterrupted operation.
- Do not purchase, upgrade, or enable paid add-ons without my explicit approval.
- Present expected costs and any reliability limitations before production launch.

## 13. Documentation, Tests, and Change Management

For every implementation stage:

1. Inspect existing source and relevant current official documentation.
2. State the proposed change and any material trade-off.
3. Implement in small, reviewable steps.
4. Add/update tests and run them.
5. Run the existing Expo lint/typecheck/test/security workflow for mobile changes.
6. Run the web lint/typecheck/test/build workflow for web changes.
7. Test authentication, data isolation, migration, account linking, and relevant cross-client behavior.
8. Update database migrations, environment examples, architecture notes, and the feature-parity checklist.
9. Review the diff for accidental secrets, data loss, or unrelated changes.
10. Commit and push only completed, tested changes to the correct repository.

Never claim a test, migration, SMS delivery, GitHub push, account connection, or deployment succeeded unless it actually did.

Use synthetic test data, not my real business financial data.

## 14. Required User Assistance and Credential Handling

Ask me for help when access, account configuration, or a manual action is required. Be specific about the exact page, menu, setting, callback URL, secret name, or approval needed.

Potential setup items include:

- Supabase project creation/connection and project URL/publishable key configuration.
- Google Cloud OAuth consent screen and OAuth client credentials.
- Supabase Auth provider and redirect URL configuration.
- SMS.ir panel access, approved verification template, API key, and template ID.
- Supabase Auth Send SMS Hook configuration and Edge Function secrets.
- Vercel account authorization and GitHub integration.
- Admin account identification and secure role assignment.
- Explicit approval of the 30-day deletion policy and any paid plan.

Never ask me to paste passwords, private API keys, OAuth client secrets, service-role keys, or recovery codes into chat. Prefer secure browser authorization or instruct me to enter secrets directly in the relevant provider dashboard/secret manager. If browser access to SMS.ir is unavailable, tell me and ask me to open the official panel page or provide sanitized instructions. Never request screenshots containing API keys or account secrets.

## 15. Acceptance Criteria for This Feature

Do not mark the feature complete until all applicable criteria are actually tested:

- Guest mode works without registration and stores guest records in AsyncStorage.
- The entry screen offers Google, phone OTP, and Guest options.
- Guest warning is shown and understood before continuing.
- Google OAuth works on the supported mobile and web platforms.
- SMS.ir sends Supabase-generated OTPs through the approved secure hook and Supabase verifies them.
- The same Supabase identity works across mobile and web.
- A guest can migrate local records to a newly authenticated cloud account without data loss or duplicates.
- A user who registers on web can sign into mobile and see the same cloud data, and vice versa.
- Registered financial records are not persisted to local storage.
- Registered users see a clear offline state; no false claim of offline financial-data support is made.
- Realtime updates propagate between active mobile and web sessions.
- RLS prevents one user from reading or modifying another user's data.
- Admin Dashboard is protected by server-enforced admin authorization.
- The inactivity warning is sent at the approved day-15 point and deletion is scheduled for day 30, with reactivation cancelling deletion.
- Deletion behavior is tested in a non-production environment and is not enabled in production without my explicit approval.
- Vercel/Supabase plan limits and costs are disclosed and the selected plans comply with current provider terms.
- Existing Expo build, lint, typecheck, and test workflows remain intact.

## 16. How to Start

Start by inspecting both repositories and the existing local mobile project. Then produce:

1. An inventory of existing features and AsyncStorage data structures.
2. A concise architecture proposal showing Guest Mode vs Registered Mode.
3. A Supabase schema/migration plan.
4. An authentication plan for Google and SMS.ir OTP.
5. An account-linking and guest-migration plan.
6. A web/admin dashboard plan.
7. An inactivity warning/deletion plan, including notification channels and destructive-operation safeguards.
8. A list of exact account permissions or manual actions required from me.

Do not perform destructive changes, enable real SMS sending, activate production account deletion, buy/upgrade plans, or deploy a commercial production site until the relevant approvals are obtained. After the plan is reviewed, proceed with all safe implementation work that does not require my approval.
