// Malimo account lifecycle job.
// Day 15: one inactivity warning. Day 30: account deletion.
//
// SAFETY: this function is dry-run by default.
// - Warnings are sent only when ACCOUNT_WARNINGS_ENABLED=true.
// - Deletion runs only when ACCOUNT_DELETION_ENABLED=true AND
//   LIFECYCLE_DELETION_CONFIRM=I_UNDERSTAND_ACCOUNT_DELETION_IS_IRREVERSIBLE.
// Both flags require explicit product-owner approval before production use.
//
// Call it from Supabase Cron with the x-cron-secret header.
// See malimo-web/docs/ARCHITECTURE.md for setup.
import { createServiceClient, logAccountEvent } from '../_shared/logging.ts';
import { maskPhone, sendSmsirVerify, toSmsirMobile } from '../_shared/smsir.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function timingSafeEqual(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

type ProfileRow = {
  id: string;
  last_activity_at: string;
  lifecycle_state: string;
  warning_sent_at: string | null;
  scheduled_deletion_at: string | null;
};

async function sendWarningEmail(
  to: string,
  scheduledDate: string,
): Promise<{ ok: boolean; detail?: string }> {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('LIFECYCLE_FROM_EMAIL');
  if (!apiKey || !from) {
    return { ok: false, detail: 'email_provider_not_configured' };
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: 'هشدار عدم فعالیت حساب مالیمو',
        text: [
          'حساب مالیمو شما ۱۵ روز است که استفاده نشده است.',
          `اگر تا تاریخ ${scheduledDate} (UTC) وارد نشوید، حساب و همه اطلاعات مالی ابری شما پس از ۳۰ روز عدم فعالیت حذف می‌شود.`,
          'برای جلوگیری از حذف، وارد برنامه موبایل یا وب‌سایت مالیمو شوید و از آن استفاده کنید.',
          'پس از ورود، حذف برنامه‌ریزی‌شده به‌طور خودکار لغو می‌شود.',
        ].join('\n'),
      }),
    });
    return { ok: response.ok, detail: response.ok ? undefined : 'email_provider_rejected' };
  } catch {
    return { ok: false, detail: 'email_provider_unreachable' };
  }
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const expectedSecret = Deno.env.get('LIFECYCLE_CRON_SECRET');
  const providedSecret = request.headers.get('x-cron-secret') ?? '';
  if (!expectedSecret || !timingSafeEqual(expectedSecret, providedSecret)) {
    return json({ error: 'unauthorized' }, 401);
  }

  const admin = createServiceClient();
  if (!admin) {
    return json({ error: 'server_not_configured' }, 500);
  }

  const warningsEnabled = Deno.env.get('ACCOUNT_WARNINGS_ENABLED') === 'true';
  const deletionEnabled =
    Deno.env.get('ACCOUNT_DELETION_ENABLED') === 'true' &&
    Deno.env.get('LIFECYCLE_DELETION_CONFIRM') ===
      'I_UNDERSTAND_ACCOUNT_DELETION_IS_IRREVERSIBLE';
  const protectedIds = new Set(
    (Deno.env.get('LIFECYCLE_PROTECTED_USER_IDS') ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  );

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const warnCutoff = new Date(now - 15 * DAY_MS).toISOString();
  const deleteCutoff = new Date(now - 30 * DAY_MS).toISOString();

  const summary = {
    dryRun: !warningsEnabled || !deletionEnabled,
    warningsEnabled,
    deletionEnabled,
    warningCandidates: 0,
    warningsSent: 0,
    warningFailures: 0,
    deletionCandidates: 0,
    deletions: 0,
    skippedAdmins: 0,
    errors: [] as string[],
  };

  async function isAdmin(profile: Pick<ProfileRow, 'id'>): Promise<boolean> {
    if (protectedIds.has(profile.id)) return true;
    const { data } = await admin
      .from('admin_users')
      .select('user_id')
      .eq('user_id', profile.id)
      .maybeSingle();
    return Boolean(data);
  }

  // -------------------------------------------------------------------------
  // 1) Day-15 inactivity warnings
  // -------------------------------------------------------------------------
  const { data: warnProfiles, error: warnError } = await admin
    .from('profiles')
    .select('id, last_activity_at, lifecycle_state, warning_sent_at, scheduled_deletion_at')
    .eq('lifecycle_state', 'active')
    .lte('last_activity_at', warnCutoff)
    .limit(500);

  if (warnError) {
    return json({ error: 'query_failed' }, 500);
  }

  for (const profile of (warnProfiles ?? []) as ProfileRow[]) {
    try {
      if (await isAdmin(profile)) {
        summary.skippedAdmins += 1;
        continue;
      }
      summary.warningCandidates += 1;
      if (!warningsEnabled) continue;

      const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
      if (userError || !userData.user) {
        summary.warningFailures += 1;
        await logAccountEvent({
          userId: profile.id,
          eventType: 'warning_failed',
          status: 'failed',
          detail: 'auth_user_lookup_failed',
        });
        continue;
      }

      const user = userData.user;
      const scheduledAt = new Date(new Date(profile.last_activity_at).getTime() + 30 * DAY_MS);
      const scheduledDate = scheduledAt.toISOString().slice(0, 10);

      // Prefer SMS.ir for a verified phone. Email is optional and needs a
      // configured provider.
      const phoneMobile =
        user.phone && user.phone_confirmed_at ? toSmsirMobile(user.phone) : null;
      const canEmail =
        Boolean(user.email && user.email_confirmed_at) &&
        Boolean(Deno.env.get('RESEND_API_KEY')) &&
        Boolean(Deno.env.get('LIFECYCLE_FROM_EMAIL'));

      let channel: 'sms' | 'email' | null = null;
      let delivered = false;
      let detail: string | undefined;

      if (phoneMobile) {
        channel = 'sms';
        const templateId = Deno.env.get('SMSIR_WARNING_TEMPLATE_ID');
        const dateParam = Deno.env.get('SMSIR_WARNING_DATE_PARAMETER_NAME') ?? 'date';
        if (!templateId) {
          detail = 'warning_template_not_configured';
        } else {
          const result = await sendSmsirVerify({
            mobile: phoneMobile,
            templateId,
            parameters: [{ name: dateParam, value: scheduledDate }],
          });
          delivered = result.ok;
          if (!result.ok) detail = 'provider_rejected';
          await admin.from('sms_delivery_logs').insert({
            purpose: 'inactivity_warning',
            phone_masked: maskPhone(user.phone ?? ''),
            status: result.ok ? 'sent' : 'failed',
            provider_status: result.providerStatus,
          });
        }
      } else if (canEmail && user.email) {
        channel = 'email';
        const result = await sendWarningEmail(user.email, scheduledDate);
        delivered = result.ok;
        detail = result.detail;
      } else {
        detail = 'no_verified_channel';
      }

      if (!delivered) {
        summary.warningFailures += 1;
        await logAccountEvent({
          userId: profile.id,
          eventType: 'warning_failed',
          channel: channel ?? undefined,
          status: channel ? 'failed' : 'skipped',
          detail: detail ?? 'delivery_failed',
        });
        continue;
      }

      // Idempotent transition: only an active profile moves to warning_sent.
      const { data: updated, error: updateError } = await admin
        .from('profiles')
        .update({
          lifecycle_state: 'warning_sent',
          warning_sent_at: new Date().toISOString(),
          scheduled_deletion_at: scheduledAt.toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id)
        .eq('lifecycle_state', 'active')
        .select('id')
        .maybeSingle();

      if (updateError || !updated) {
        summary.warningFailures += 1;
        await logAccountEvent({
          userId: profile.id,
          eventType: 'warning_failed',
          channel,
          status: 'failed',
          detail: 'profile_update_failed',
        });
        continue;
      }

      await logAccountEvent({
        userId: profile.id,
        eventType: 'warning_sent',
        channel,
        status: 'ok',
        detail: `scheduled_deletion=${scheduledDate}`,
      });
      summary.warningsSent += 1;
    } catch {
      summary.warningFailures += 1;
      summary.errors.push('warning_processing_error');
    }
  }

  // -------------------------------------------------------------------------
  // 2) Day-30 deletions (never runs without explicit approval flags)
  // -------------------------------------------------------------------------
  const { data: deletionProfiles, error: deletionError } = await admin
    .from('profiles')
    .select('id, last_activity_at, lifecycle_state, warning_sent_at, scheduled_deletion_at')
    .in('lifecycle_state', ['warning_sent', 'deletion_pending'])
    .not('warning_sent_at', 'is', null)
    .lte('last_activity_at', deleteCutoff)
    .lte('scheduled_deletion_at', nowIso)
    .limit(200);

  if (deletionError) {
    return json({ error: 'query_failed', summary }, 500);
  }

  for (const profile of (deletionProfiles ?? []) as ProfileRow[]) {
    try {
      if (await isAdmin(profile)) {
        summary.skippedAdmins += 1;
        continue;
      }
      summary.deletionCandidates += 1;
      if (!deletionEnabled) continue;

      // Re-check activity immediately before deletion and claim the row.
      // A concurrent touch_activity() resets the state to active and wins.
      const { data: claimed } = await admin
        .from('profiles')
        .update({ lifecycle_state: 'deletion_pending', updated_at: new Date().toISOString() })
        .eq('id', profile.id)
        .in('lifecycle_state', ['warning_sent', 'deletion_pending'])
        .not('warning_sent_at', 'is', null)
        .lte('last_activity_at', deleteCutoff)
        .lte('scheduled_deletion_at', nowIso)
        .select('id')
        .maybeSingle();

      if (!claimed) continue;

      const { error: deleteError } = await admin.auth.admin.deleteUser(profile.id);
      if (deleteError) {
        await admin
          .from('profiles')
          .update({ lifecycle_state: 'warning_sent', updated_at: new Date().toISOString() })
          .eq('id', profile.id);
        await logAccountEvent({
          userId: profile.id,
          eventType: 'cleanup_failed',
          status: 'failed',
          detail: 'auth_delete_user_failed',
        });
        summary.errors.push('deletion_failed');
        continue;
      }

      await logAccountEvent({
        userId: profile.id,
        eventType: 'account_deleted',
        status: 'ok',
        detail: 'inactivity_30_days',
      });
      summary.deletions += 1;
    } catch {
      summary.errors.push('deletion_processing_error');
    }
  }

  return json({ ok: true, summary });
});
