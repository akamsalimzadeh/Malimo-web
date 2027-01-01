'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { deleteUserAccount, reactivateUser, suspendUser } from '@/app/admin/actions';
import BrandMark from '@/components/BrandMark';
import type {
  AdminActionResult,
  AdminAuditRow,
  AdminEventRow,
  AdminMetrics,
  AdminSmsRow,
  AdminUserRow,
} from '@/lib/admin-types';
import { toPersianDigits } from '@/lib/digits';

const PROVIDER_LABEL: Record<string, string> = {
  google: 'گوگل',
  phone: 'شماره موبایل',
  email: 'ایمیل',
  anonymous: 'ناشناس',
};

const STATUS_FILTERS = [
  { key: 'all', label: 'همه' },
  { key: 'active', label: 'فعال' },
  { key: 'warning_sent', label: 'هشدار فرستاده شد' },
  { key: 'deletion_pending', label: 'در انتظار حذف' },
  { key: 'suspended', label: 'معلق' },
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number]['key'];

export default function AdminDashboard({
  rows,
  events,
  audits,
  sms,
  metrics,
}: {
  actorId: string;
  rows: AdminUserRow[];
  events: AdminEventRow[];
  audits: AdminAuditRow[];
  sms: AdminSmsRow[];
  metrics: AdminMetrics;
}) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [result, setResult] = useState<AdminActionResult | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const queryDigits = query.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    return rows.filter((row) => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'suspended'
            ? row.suspended
            : !row.suspended && row.lifecycleState === filter;
      if (!matchesFilter) return false;
      if (!query) return true;
      return (
        row.id.toLowerCase().includes(query) ||
        (row.email ?? '').toLowerCase().includes(query) ||
        (row.phone ?? '').includes(queryDigits) ||
        row.providers.some((provider) => provider.toLowerCase().includes(query))
      );
    });
  }, [filter, rows, search]);

  async function runAction(id: string, action: (targetId: string) => Promise<AdminActionResult>) {
    if (pendingId) return;
    setPendingId(id);
    setResult(null);
    try {
      const outcome = await action(id);
      setResult(outcome);
      if (outcome.ok) router.refresh();
    } catch {
      setResult({ ok: false, error: 'درخواست انجام نشد. اتصال را بررسی کنید.' });
    } finally {
      setPendingId(null);
    }
  }

  function askSuspend(row: AdminUserRow) {
    if (row.isAdmin) {
      setResult({ ok: false, error: 'حساب‌های مدیر را نمی‌توان تعلیق کرد.' });
      return;
    }
    const confirmed = window.confirm(
      `حساب ${row.userLabel} معلق شود؟ کاربر دیگر نمی‌تواند وارد شود تا زمانی که دوباره فعال شود.`,
    );
    if (confirmed) void runAction(row.id, suspendUser);
  }

  function askReactivate(row: AdminUserRow) {
    const confirmed = window.confirm(`حساب ${row.userLabel} دوباره فعال شود؟`);
    if (confirmed) void runAction(row.id, reactivateUser);
  }

  async function confirmDelete() {
    if (!deleteTarget || !deleteConfirmed) return;
    const targetId = deleteTarget.id;
    setDeleteTarget(null);
    setDeleteConfirmed(false);
    await runAction(targetId, deleteUserAccount);
  }

  const metricCards: { label: string; value: number }[] = [
    { label: 'کل حساب‌ها', value: metrics.totalUsers },
    { label: 'فعال', value: metrics.activeUsers },
    { label: 'هشدار فرستاده شد', value: metrics.warningSent },
    { label: 'در انتظار حذف', value: metrics.deletionPending },
    { label: 'معلق', value: metrics.suspended },
    { label: 'خطای پیامک / چرخه', value: metrics.failedSms + metrics.failedLifecycle },
  ];

  return (
    <div className="min-h-screen bg-primary/[0.04]">
      <header className="border-b border-navy/10 bg-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3 rounded-lg">
            <BrandMark className="h-10 w-10" />
            <span className="leading-tight">
              <span className="block text-lg font-black">مالیمو</span>
              <span className="block text-[11px] text-white/60">پنل مدیریت</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="rounded-xl border border-white/20 px-3 py-2 text-xs text-white/75">
              فقط اطلاعات حساب و عملیات؛ بدون مشاهدهٔ اطلاعات مالی
            </span>
            <Link
              href="/dashboard"
              className="inline-flex min-h-10 items-center rounded-xl bg-white px-4 text-xs font-bold text-navy hover:bg-primary/10"
            >
              داشبورد من
            </Link>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="min-h-10 rounded-xl border border-white/25 px-4 text-xs font-bold text-white hover:bg-white/10"
              >
                خروج
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
        <section aria-labelledby="metrics-title">
          <h1 id="metrics-title" className="text-lg font-black text-navy">
            نمای کلی
          </h1>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {metricCards.map((card) => (
              <div key={card.label} className="rounded-2xl border border-navy/10 bg-white p-4">
                <p className="text-[11px] text-secondary">{card.label}</p>
                <p className="tnum mt-2 text-2xl font-black text-navy">
                  {toPersianDigits(card.value)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {result && (
          <div
            role={result.ok ? 'status' : 'alert'}
            className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-sm leading-7 ${
              result.ok
                ? 'border-primary/25 bg-white text-navy'
                : 'border-navy/25 bg-primary/5 text-navy'
            }`}
          >
            <span>{result.ok ? result.message : result.error}</span>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-secondary hover:bg-navy/5"
              aria-label="بستن پیام"
            >
              ×
            </button>
          </div>
        )}

        <section className="rounded-2xl border border-navy/10 bg-white" aria-labelledby="users-title">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-navy/10 p-5">
            <div>
              <h2 id="users-title" className="text-base font-black text-navy">
                حساب‌های کاربری
              </h2>
              <p className="mt-1 text-xs text-secondary">
                جست‌وجو با ایمیل، شماره موبایل، شناسه یا روش ورود
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="admin-search" className="sr-only">
                جست‌وجوی کاربر
              </label>
              <input
                id="admin-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="جست‌وجو…"
                className="min-h-10 w-56 rounded-xl border border-navy/15 px-3.5 text-sm focus:border-primary focus:outline-none"
              />
              <label htmlFor="admin-filter" className="sr-only">
                پالایش وضعیت
              </label>
              <select
                id="admin-filter"
                value={filter}
                onChange={(event) => setFilter(event.target.value as StatusFilter)}
                className="min-h-10 rounded-xl border border-navy/15 bg-white px-3 text-sm focus:border-primary focus:outline-none"
              >
                {STATUS_FILTERS.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-navy/10 text-secondary">
                  <th className="px-5 py-3 font-bold">حساب</th>
                  <th className="px-3 py-3 font-bold">روش ورود</th>
                  <th className="px-3 py-3 font-bold">تاریخ عضویت</th>
                  <th className="px-3 py-3 font-bold">آخرین فعالیت</th>
                  <th className="px-3 py-3 font-bold">چرخهٔ حساب</th>
                  <th className="px-3 py-3 font-bold">حذف زمان‌بندی‌شده</th>
                  <th className="px-3 py-3 font-bold">وضعیت</th>
                  <th className="px-5 py-3 font-bold">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-secondary">
                      حسابی با این مشخصات پیدا نشد.
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => (
                    <tr key={row.id} className="border-b border-navy/[0.06] last:border-0">
                      <td className="max-w-[220px] px-5 py-3.5">
                        <p className="truncate font-bold text-navy" title={row.userLabel}>
                          {row.email ?? row.phone ?? 'بدون ایمیل یا شماره'}
                        </p>
                        <p className="mt-1 truncate font-mono text-[10px] text-secondary" dir="ltr">
                          {row.id}
                        </p>
                        {row.isAdmin && (
                          <span className="mt-1 inline-block rounded-md bg-navy px-2 py-0.5 text-[10px] font-bold text-white">
                            مدیر
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-secondary">
                        {row.providers.length > 0
                          ? row.providers
                              .map((provider) => PROVIDER_LABEL[provider] ?? provider)
                              .join('، ')
                          : '—'}
                      </td>
                      <td className="px-3 py-3.5 text-secondary">{row.createdAtFa}</td>
                      <td className="px-3 py-3.5 text-secondary">
                        {row.lastActivityFa ?? '—'}
                      </td>
                      <td className="px-3 py-3.5">
                        <span className="rounded-lg bg-primary/5 px-2.5 py-1.5 font-bold text-navy">
                          {row.lifecycleLabel}
                        </span>
                        {row.warningSentFa && (
                          <p className="mt-1 text-[10px] text-secondary">
                            هشدار: {row.warningSentFa}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-secondary">
                        {row.scheduledDeletionFa ?? '—'}
                      </td>
                      <td className="px-3 py-3.5">
                        {row.suspended ? (
                          <span className="font-bold text-navy">معلق</span>
                        ) : (
                          <span className="text-primary">فعال</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {row.suspended ? (
                            <button
                              type="button"
                              onClick={() => askReactivate(row)}
                              disabled={pendingId !== null}
                              className="min-h-9 rounded-lg bg-primary px-3 text-xs font-bold text-white hover:bg-deep disabled:opacity-50"
                            >
                              فعال‌سازی
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => askSuspend(row)}
                              disabled={pendingId !== null || row.isAdmin}
                              className="min-h-9 rounded-lg border border-navy/20 px-3 text-xs font-bold text-navy hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              تعلیق
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(row);
                              setDeleteConfirmed(false);
                            }}
                            disabled={pendingId !== null || row.isAdmin}
                            className="min-h-9 rounded-lg border border-navy/20 px-3 text-xs font-bold text-secondary hover:border-navy hover:text-navy disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            حذف
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-navy/10 bg-white p-5" aria-labelledby="events-title">
            <h2 id="events-title" className="text-base font-black text-navy">
              رویدادهای چرخهٔ حساب و اعلان‌ها
            </h2>
            {events.length === 0 ? (
              <p className="mt-4 text-xs text-secondary">هنوز رویدادی ثبت نشده است.</p>
            ) : (
              <ul className="mt-3 divide-y divide-navy/[0.06] text-xs">
                {events.slice(0, 20).map((event) => (
                  <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span>
                      <span className="block font-bold text-navy">{event.eventLabel}</span>
                      <span className="mt-1 block text-[10px] text-secondary">
                        {event.userLabel} · {event.createdAtFa}
                        {event.channel ? ` · ${event.channel === 'sms' ? 'پیامک' : 'ایمیل'}` : ''}
                        {event.detail ? ` · ${event.detail}` : ''}
                      </span>
                    </span>
                    <span
                      className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                        event.status === 'ok'
                          ? 'bg-primary/10 text-primary'
                          : 'bg-navy/10 text-navy'
                      }`}
                    >
                      {event.status === 'ok' ? 'موفق' : event.status === 'failed' ? 'ناموفق' : 'رد شد'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="space-y-6">
            <section className="rounded-2xl border border-navy/10 bg-white p-5" aria-labelledby="sms-title">
              <h2 id="sms-title" className="text-base font-black text-navy">
                وضعیت ارسال پیامک
              </h2>
              {sms.length === 0 ? (
                <p className="mt-4 text-xs text-secondary">هنوز پیامکی ارسال نشده است.</p>
              ) : (
                <ul className="mt-3 max-h-52 divide-y divide-navy/[0.06] overflow-y-auto text-xs">
                  {sms.slice(0, 20).map((log) => (
                    <li key={log.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span>
                        <span className="block font-bold text-navy">{log.purposeLabel}</span>
                        <span className="mt-1 block text-[10px] text-secondary">
                          {log.createdAtFa}
                          {log.providerStatus != null
                            ? ` · کد پاسخ سرویس: ${toPersianDigits(log.providerStatus)}`
                            : ''}
                        </span>
                      </span>
                      <span
                        className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                          log.status === 'sent'
                            ? 'bg-primary/10 text-primary'
                            : 'bg-navy/10 text-navy'
                        }`}
                      >
                        {log.status === 'sent' ? 'ارسال شد' : 'ناموفق'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-navy/10 bg-white p-5" aria-labelledby="audit-title">
              <h2 id="audit-title" className="text-base font-black text-navy">
                گزارش ممیزی مدیران
              </h2>
              {audits.length === 0 ? (
                <p className="mt-4 text-xs text-secondary">هنوز عملیات مدیریتی ثبت نشده است.</p>
              ) : (
                <ul className="mt-3 max-h-52 divide-y divide-navy/[0.06] overflow-y-auto text-xs">
                  {audits.slice(0, 20).map((audit) => (
                    <li key={audit.id} className="py-2.5">
                      <span className="block font-bold text-navy">{audit.actionLabel}</span>
                      <span className="mt-1 block text-[10px] text-secondary">
                        مجری: {audit.actorLabel} · هدف: {audit.targetLabel} · {audit.createdAtFa}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </main>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6">
            <h2 id="delete-dialog-title" className="text-lg font-black text-navy">
              حذف کامل حساب
            </h2>
            <p className="mt-3 text-sm leading-7 text-secondary">
              حساب <strong className="text-navy">{deleteTarget.userLabel}</strong> و همهٔ اطلاعات مالی وابسته به آن برای همیشه حذف می‌شود. این کار بازگشت‌پذیر نیست.
            </p>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-primary/5 p-3.5 text-xs font-bold leading-6 text-navy">
              <input
                type="checkbox"
                checked={deleteConfirmed}
                onChange={(event) => setDeleteConfirmed(event.target.checked)}
                className="mt-1 h-4 w-4 accent-[#1E63E9]"
              />
              می‌فهمم که حذف حساب بازگشت‌پذیر نیست و همهٔ اطلاعات مالی این کاربر حذف می‌شود.
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteConfirmed(false);
                }}
                className="min-h-11 rounded-xl px-4 text-sm font-bold text-secondary hover:bg-navy/5"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={!deleteConfirmed}
                className="min-h-11 rounded-xl bg-navy px-5 text-sm font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                حذف کامل حساب
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
