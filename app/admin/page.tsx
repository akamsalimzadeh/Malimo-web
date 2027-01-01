import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import AdminDashboard from '@/components/AdminDashboard';
import BrandMark from '@/components/BrandMark';
import type {
  AdminAuditRow,
  AdminEventRow,
  AdminMetrics,
  AdminSmsRow,
  AdminUserRow,
} from '@/lib/admin-types';
import { createAdminClient, isAdminClientConfigured } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'پنل مدیریت' };
export const dynamic = 'force-dynamic';

const dateFormatter = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Tehran',
});

function formatFa(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return dateFormatter.format(date);
}

const LIFECYCLE_LABEL: Record<string, string> = {
  active: 'فعال',
  warning_sent: 'هشدار فرستاده شد',
  deletion_pending: 'در انتظار حذف',
  deletion_cancelled: 'حذف لغو شد',
};

const EVENT_LABEL: Record<string, string> = {
  warning_sent: 'هشدار عدم فعالیت فرستاده شد',
  warning_failed: 'ارسال هشدار ناموفق بود',
  deletion_scheduled: 'حذف زمان‌بندی شد',
  deletion_cancelled: 'حذف با ورود کاربر لغو شد',
  account_deleted: 'حساب حذف شد',
  reactivation_confirmation: 'پیام فعال‌سازی مجدد',
  cleanup_failed: 'خطای پاک‌سازی',
};

const AUDIT_LABEL: Record<string, string> = {
  suspend_user: 'تعلیق حساب',
  reactivate_user: 'فعال‌سازی حساب',
  delete_user: 'حذف حساب',
  grant_admin: 'اعطای دسترسی مدیر',
  revoke_admin: 'گرفتن دسترسی مدیر',
};

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-primary/5 px-5">
      <div className="w-full max-w-md rounded-2xl border border-navy/10 bg-white p-8 text-center">
        <BrandMark className="mx-auto h-12 w-12" />
        <h1 className="mt-5 text-xl font-black text-navy">{title}</h1>
        <p className="mt-3 text-sm leading-7 text-secondary">{body}</p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-bold text-white hover:bg-deep"
        >
          بازگشت به داشبورد
        </Link>
      </div>
    </main>
  );
}

type AuthUser = {
  id: string;
  email?: string | null;
  phone?: string | null;
  created_at?: string | null;
  app_metadata?: { providers?: unknown } | null;
  identities?: { provider?: string | null }[] | null;
};

type ProfileLite = {
  id: string;
  last_activity_at: string | null;
  lifecycle_state: string | null;
  warning_sent_at: string | null;
  scheduled_deletion_at: string | null;
  suspended_at: string | null;
};

export default async function AdminPage() {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return <Notice title="سرویس ابری پیکربندی نشده است" body="متغیرهای Supabase در تنظیمات میزبان تنظیم نشده‌اند." />;
  }

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const actorId = claimsData?.claims?.sub;
  if (claimsError || typeof actorId !== 'string') {
    redirect('/login?next=/admin');
  }

  // Server-side authorization: admin_users is managed only on the server.
  const { data: adminRow } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', actorId)
    .maybeSingle();
  if (!adminRow) {
    return (
      <Notice
        title="این صفحه فقط برای مدیر است"
        body="حساب شما دسترسی مدیر ندارد. اگر فکر می‌کنید اشتباهی رخ داده، با مالک محصول تماس بگیرید."
      />
    );
  }

  if (!isAdminClientConfigured()) {
    return (
      <Notice
        title="کلید سرور تنظیم نشده است"
        body="برای استفاده از پنل مدیریت، مقدار SUPABASE_SERVICE_ROLE_KEY باید فقط در تنظیمات سرور تنظیم شود."
      />
    );
  }

  const admin = createAdminClient();

  // Auth users (paginated). Account metadata only; no financial rows here.
  const authUsers: AuthUser[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users) break;
    authUsers.push(...(data.users as unknown as AuthUser[]));
    if (data.users.length < 200) break;
  }

  const [{ data: profiles }, { data: adminRows }, { data: events }, { data: audits }, { data: smsLogs }] =
    await Promise.all([
      admin
        .from('profiles')
        .select('id, last_activity_at, lifecycle_state, warning_sent_at, scheduled_deletion_at, suspended_at'),
      admin.from('admin_users').select('user_id'),
      admin
        .from('account_events')
        .select('id, user_id, event_type, channel, status, detail, created_at')
        .order('created_at', { ascending: false })
        .limit(60),
      admin
        .from('admin_audit_logs')
        .select('id, actor_id, action, target_user_id, created_at')
        .order('created_at', { ascending: false })
        .limit(60),
      admin
        .from('sms_delivery_logs')
        .select('id, purpose, status, provider_status, created_at')
        .order('created_at', { ascending: false })
        .limit(60),
    ]);

  const profileById = new Map<string, ProfileLite>(
    ((profiles ?? []) as ProfileLite[]).map((profile) => [profile.id, profile]),
  );
  const adminIds = new Set<string>(((adminRows ?? []) as { user_id: string }[]).map((row) => row.user_id));

  const userLabelById = new Map<string, string>();
  const rows: AdminUserRow[] = authUsers.map((user) => {
    const profile = profileById.get(user.id);
    const email = typeof user.email === 'string' && user.email ? user.email : null;
    const phone = typeof user.phone === 'string' && user.phone ? user.phone : null;
    const label = email ?? phone ?? `کاربر ${user.id.slice(0, 8)}`;
    userLabelById.set(user.id, label);
    const providers = Array.isArray(user.app_metadata?.providers)
      ? (user.app_metadata.providers as unknown[]).filter((item): item is string => typeof item === 'string')
      : (user.identities ?? [])
          .map((identity) => identity.provider)
          .filter((item): item is string => typeof item === 'string');
    const lifecycleState = profile?.lifecycle_state ?? 'active';
    return {
      id: user.id,
      email,
      phone,
      providers: [...new Set(providers)],
      createdAtFa: formatFa(user.created_at) ?? '—',
      lastActivityFa: formatFa(profile?.last_activity_at),
      lifecycleState,
      lifecycleLabel: LIFECYCLE_LABEL[lifecycleState] ?? lifecycleState,
      warningSentFa: formatFa(profile?.warning_sent_at),
      scheduledDeletionFa: formatFa(profile?.scheduled_deletion_at),
      suspended: Boolean(profile?.suspended_at),
      isAdmin: adminIds.has(user.id),
      userLabel: label,
    };
  });

  const eventRows: AdminEventRow[] = (
    (events ?? []) as {
      id: string;
      user_id: string;
      event_type: string;
      channel: string | null;
      status: 'ok' | 'failed' | 'skipped';
      detail: string | null;
      created_at: string;
    }[]
  ).map((event) => ({
    id: event.id,
    userLabel: userLabelById.get(event.user_id) ?? `کاربر ${event.user_id.slice(0, 8)}`,
    eventLabel: EVENT_LABEL[event.event_type] ?? event.event_type,
    channel: event.channel,
    status: event.status,
    detail: event.detail,
    createdAtFa: formatFa(event.created_at) ?? '—',
  }));

  const auditRows: AdminAuditRow[] = (
    (audits ?? []) as {
      id: string;
      actor_id: string;
      action: string;
      target_user_id: string | null;
      created_at: string;
    }[]
  ).map((audit) => ({
    id: audit.id,
    actorLabel:
      userLabelById.get(audit.actor_id) ??
      (audit.actor_id === actorId ? 'شما' : audit.actor_id.slice(0, 8)),
    actionLabel: AUDIT_LABEL[audit.action] ?? audit.action,
    targetLabel: audit.target_user_id
      ? (userLabelById.get(audit.target_user_id) ?? audit.target_user_id.slice(0, 8))
      : '—',
    createdAtFa: formatFa(audit.created_at) ?? '—',
  }));

  const smsRows: AdminSmsRow[] = (
    (smsLogs ?? []) as {
      id: string;
      purpose: string;
      status: string;
      provider_status: number | null;
      created_at: string;
    }[]
  ).map((log) => ({
    id: log.id,
    purposeLabel: log.purpose === 'otp' ? 'کد ورود' : 'هشدار عدم فعالیت',
    status: log.status,
    providerStatus: log.provider_status,
    createdAtFa: formatFa(log.created_at) ?? '—',
  }));

  const metrics: AdminMetrics = {
    totalUsers: rows.length,
    activeUsers: rows.filter((row) => !row.suspended && row.lifecycleState === 'active').length,
    warningSent: rows.filter((row) => row.lifecycleState === 'warning_sent').length,
    deletionPending: rows.filter((row) => row.lifecycleState === 'deletion_pending').length,
    suspended: rows.filter((row) => row.suspended).length,
    failedSms: smsRows.filter((row) => row.status === 'failed').length,
    failedLifecycle: eventRows.filter((row) => row.status === 'failed' || row.status === 'skipped').length,
  };

  return (
    <AdminDashboard
      actorId={actorId}
      rows={rows}
      events={eventRows}
      audits={auditRows}
      sms={smsRows}
      metrics={metrics}
    />
  );
}
