'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import BrandMark from '@/components/BrandMark';
import EntryForm from '@/components/EntryForm';
import TrendChart from '@/components/TrendChart';
import {
  buildReportRanges,
  buildTrend,
  formatNumber,
  groupEntries,
  jalaliLabel,
  PERIODS,
  reportTotals,
  toPersianDigits,
  type Period,
} from '@/lib/analytics';
import { createClient } from '@/lib/supabase/client';
import {
  ENTRY_SELECT,
  expenses,
  hasEntryData,
  income,
  isVersionConflict,
  makeEmptyEntry,
  mapRowToCloudEntry,
  net,
  sortEntries,
  toEntryPayload,
  validateEntry,
  type CloudEntry,
  type Entry,
  type EntryRow,
} from '@/lib/entries';

type SyncState = 'online' | 'syncing' | 'offline' | 'error';

const SYNC_LABEL: Record<SyncState, string> = {
  online: 'ذخیره در فضای ابری',
  syncing: 'در حال همگام‌سازی…',
  offline: 'آفلاین؛ ثبت و ویرایش مسدود است',
  error: 'خطای همگام‌سازی؛ دوباره تلاش کنید',
};

const SYNC_DOT: Record<SyncState, string> = {
  online: 'bg-primary',
  syncing: 'bg-primary animate-pulse',
  offline: 'bg-secondary',
  error: 'bg-navy',
};

function detailRows(entry: Entry): [string, number][] {
  return [
    ['اقساط', entry.installments.reduce((total, value) => total + value, 0)],
    ['خرج منزل', entry.home.reduce((total, value) => total + value, 0)],
    ['خرج کسب‌وکار', entry.shopExpense.reduce((total, item) => total + item.amount, 0)],
    ['کرایه کسب‌وکار', entry.shopRent],
    ['کرایه منزل', entry.homeRent],
    ['قبض گاز کسب‌وکار', entry.gas],
    ['قبض آب کسب‌وکار', entry.water],
    ['قبض برق کسب‌وکار', entry.electricity],
    ['سود کسب‌وکار', income(entry)],
    ['پول خارج از منبع درآمد', entry.external],
    ['مجموع سود کسب‌وکار', income(entry)],
    ['مجموع خرج کل', expenses(entry)],
    ['سود خالص کل', net(entry)],
  ];
}

function toman(value: number): string {
  return `${formatNumber(value)} تومان`;
}

export default function DashboardClient({
  userId,
  userLabel,
  isAdmin,
  initialEntries,
  today,
  initialLoadError,
}: {
  userId: string;
  userLabel: string;
  isAdmin: boolean;
  initialEntries: CloudEntry[];
  today: string;
  initialLoadError: string | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [entries, setEntries] = useState<CloudEntry[]>(() => sortEntries(initialEntries));
  const [sync, setSync] = useState<SyncState>('online');
  const [online, setOnline] = useState(true);
  const [syncMessage, setSyncMessage] = useState<string | null>(initialLoadError);
  const [formDate, setFormDate] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [listPeriod, setListPeriod] = useState<Period>('روزانه');
  const [chartPeriod, setChartPeriod] = useState<Period>('هفتگی');
  const [reportKey, setReportKey] = useState('thisMonth');
  const [deletingDate, setDeletingDate] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const formBaseRef = useRef<{ date: string; version: number | null } | null>(null);

  const refetch = useCallback(async (): Promise<CloudEntry[] | null> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSync('offline');
      return null;
    }
    try {
      const { data, error } = await supabase
        .from('entries')
        .select(ENTRY_SELECT)
        .order('entry_date', { ascending: false });
      if (error) {
        setSync('error');
        return null;
      }
      const fresh = sortEntries(
        ((data ?? []) as unknown as EntryRow[]).map(mapRowToCloudEntry),
      );
      setEntries(fresh);
      setSync('online');
      setSyncMessage(null);
      return fresh;
    } catch {
      setSync('error');
      return null;
    }
  }, [supabase]);

  // Online/offline state, tab visibility and resume reconciliation.
  useEffect(() => {
    const syncOnline = () => {
      setOnline(navigator.onLine);
      if (!navigator.onLine) setSync('offline');
    };
    const handleOnline = () => {
      syncOnline();
      void refetch();
    };
    const handleOffline = () => {
      syncOnline();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void refetch();
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    // Check the initial state after mount so hydration output stays stable.
    const initialCheck = window.setTimeout(syncOnline, 0);
    return () => {
      window.clearTimeout(initialCheck);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refetch]);

  // Realtime: any change to this user's entries triggers an authoritative
  // refetch. Row-level security limits events to the signed-in user.
  useEffect(() => {
    const channel = supabase
      .channel(`malimo-entries-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'entries',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void refetch();
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setSync((current) => (current === 'offline' ? current : 'error'));
        }
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refetch, supabase, userId]);

  const openForm = useCallback(
    (date: string) => {
      const existing = entries.find((item) => item.date === date);
      formBaseRef.current = { date, version: existing ? existing.version : null };
      setSaveError(null);
      setExpanded(null);
      setFormDate(date);
    },
    [entries],
  );

  const closeForm = useCallback(() => {
    setFormDate(null);
    setSaveError(null);
    formBaseRef.current = null;
  }, []);

  const handleSave = useCallback(
    async (draft: Entry): Promise<boolean> => {
      setSaveError(null);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSaveError('اتصال اینترنت قطع است. ثبت اطلاعات در حساب کاربری به اینترنت نیاز دارد.');
        return false;
      }
      const validation = validateEntry(draft);
      if (validation) {
        setSaveError(validation);
        return false;
      }

      const existing = entries.find((item) => item.date === draft.date);
      const base = formBaseRef.current;
      const expectedVersion =
        base && base.date === draft.date
          ? base.version
          : existing
            ? existing.version
            : null;

      const previous = entries;
      const optimistic: CloudEntry = {
        ...draft,
        id: existing?.id ?? `pending-${draft.date}`,
        version: (existing?.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      setEntries(sortEntries([optimistic, ...entries.filter((item) => item.date !== draft.date)]));
      setSync('syncing');
      setSaving(true);

      try {
        const { error } = await supabase.rpc('save_entry', {
          p_date: draft.date,
          p_payload: toEntryPayload(draft),
          p_expected_version: expectedVersion,
        });
        if (error) {
          setEntries(previous);
          if (isVersionConflict(error.message)) {
            const fresh = await refetch();
            const freshExisting = fresh?.find((item) => item.date === draft.date);
            formBaseRef.current = {
              date: draft.date,
              version: freshExisting ? freshExisting.version : null,
            };
            setSync('online');
            setSaveError(
              'اطلاعات این روز از دستگاه یا مرورگر دیگری تغییر کرده است. برای جایگزینی آگاهانه دوباره «ذخیره» را بزنید؛ برای نگه داشتن نسخهٔ دیگر، فرم را ببندید.',
            );
          } else {
            setSync(navigator.onLine ? 'error' : 'offline');
            setSaveError('ذخیره در فضای ابری انجام نشد. اتصال را بررسی کنید و دوباره تلاش کنید.');
          }
          return false;
        }
        const fresh = await refetch();
        if (!fresh) {
          setToast('اطلاعات ذخیره شد، اما به‌روزرسانی فهرست ممکن نشد. اتصال را بررسی کنید.');
        }
        setFormDate(null);
        formBaseRef.current = null;
        return true;
      } catch {
        setEntries(previous);
        setSync('error');
        setSaveError('ذخیره در فضای ابری انجام نشد. اتصال را بررسی کنید و دوباره تلاش کنید.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [entries, refetch, supabase],
  );

  const handleDelete = useCallback(
    async (entry: CloudEntry) => {
      if (deletingDate) return;
      const confirmed = window.confirm(`اطلاعات روز ${jalaliLabel(entry.date)} حذف شود؟`);
      if (!confirmed) return;
      if (!navigator.onLine) {
        setToast('اتصال اینترنت قطع است. حذف اطلاعات در حساب کاربری به اینترنت نیاز دارد.');
        return;
      }
      const previous = entries;
      setDeletingDate(entry.date);
      setEntries(entries.filter((item) => item.date !== entry.date));
      setSync('syncing');
      try {
        const { error } = await supabase.rpc('delete_entry', {
          p_entry_date: entry.date,
          p_expected_version: entry.version,
        });
        if (error) {
          setEntries(previous);
          if (isVersionConflict(error.message)) {
            await refetch();
            setSync('online');
            setToast('این روز از دستگاه دیگری تغییر کرده است. اطلاعات به‌روز شد؛ دوباره تصمیم بگیرید.');
          } else {
            setSync(navigator.onLine ? 'error' : 'offline');
            setToast('حذف از فضای ابری انجام نشد. دوباره تلاش کنید.');
          }
          return;
        }
        await refetch();
        setExpanded(null);
        setToast('اطلاعات روز حذف شد.');
      } catch {
        setEntries(previous);
        setSync('error');
        setToast('حذف انجام نشد. اتصال را بررسی کنید.');
      } finally {
        setDeletingDate(null);
      }
    },
    [deletingDate, entries, refetch, supabase],
  );

  const todayEntry = entries.find((item) => item.date === today) ?? makeEmptyEntry(today);
  const allIncome = entries.reduce((total, entry) => total + income(entry) + entry.external, 0);
  const allExpenses = entries.reduce((total, entry) => total + expenses(entry), 0);
  const chartPoints = useMemo(
    () => buildTrend(entries, chartPeriod, today),
    [entries, chartPeriod, today],
  );

  const listRows = useMemo(() => {
    const valid = entries.filter(hasEntryData);
    if (listPeriod === 'روزانه') {
      return valid.map((entry) => ({
        id: entry.date,
        label: `روز ${jalaliLabel(entry.date)}`,
        date: entry.date,
        entry: entry as Entry,
        cloud: entry as CloudEntry | null,
      }));
    }
    return groupEntries(valid, listPeriod).map((group) => ({
      id: group.id,
      label: group.label,
      date: group.date,
      entry: group.entry,
      cloud: null,
    }));
  }, [entries, listPeriod]);

  const reportRanges = useMemo(() => buildReportRanges(today), [today]);
  const selectedRange = reportRanges.find((range) => range.key === reportKey) ?? reportRanges[0];
  const reportEntries = useMemo(
    () =>
      entries
        .filter(
          (entry) =>
            hasEntryData(entry) &&
            entry.date >= selectedRange.from &&
            entry.date <= selectedRange.to,
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    [entries, selectedRange],
  );
  const reportTotal = useMemo(() => reportTotals(reportEntries), [reportEntries]);

  const syncLabel = SYNC_LABEL[sync];

  return (
    <div className="min-h-screen bg-primary/[0.04]">
      <div className="no-print">
        <header className="border-b border-navy/10 bg-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <Link href="/" className="flex items-center gap-3 rounded-lg">
              <BrandMark className="h-10 w-10" />
              <span className="leading-tight">
                <span className="block text-lg font-black text-navy">مالیمو</span>
                <span className="block text-[11px] text-secondary">داشبورد حساب کاربری</span>
              </span>
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex min-h-10 items-center rounded-xl border border-navy/15 px-4 text-xs font-bold text-navy hover:border-primary hover:text-primary"
                >
                  پنل مدیریت
                </Link>
              )}
              <span
                className="inline-flex min-h-10 max-w-[220px] items-center truncate rounded-xl bg-primary/5 px-4 text-xs font-bold text-navy"
                title={userLabel}
              >
                {userLabel}
              </span>
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="min-h-10 rounded-xl bg-navy px-4 text-xs font-bold text-white hover:bg-ink"
                >
                  خروج از حساب
                </button>
              </form>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6">
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-bold ${
              sync === 'offline' || sync === 'error'
                ? 'border-navy/20 bg-white text-navy'
                : 'border-primary/20 bg-white text-primary'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${SYNC_DOT[sync]}`} aria-hidden />
              {syncLabel}
            </span>
            {(sync === 'error' || online) && (
              <button
                type="button"
                onClick={() => void refetch()}
                className="rounded-lg px-2 py-1 text-secondary hover:bg-primary/5 hover:text-primary"
              >
                به‌روزرسانی
              </button>
            )}
          </div>

          {(!online || sync === 'offline') && (
            <p
              role="alert"
              className="rounded-xl border border-navy/15 bg-white p-4 text-sm leading-7 text-navy"
            >
              اتصال اینترنت قطع است. در حالت حساب کاربری، ثبت، ویرایش و حذف اطلاعات به اینترنت نیاز دارد و اطلاعات مالی روی این دستگاه ذخیره نمی‌شود. اطلاعات نمایش‌داده‌شده از حافظهٔ موقت همین صفحه است.
            </p>
          )}

          {syncMessage && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-navy/15 bg-white p-4 text-sm leading-7 text-navy"
            >
              <span>{syncMessage}</span>
              <button
                type="button"
                onClick={() => setSyncMessage(null)}
                className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-secondary hover:bg-navy/5"
                aria-label="بستن پیام"
              >
                ×
              </button>
            </div>
          )}

          {toast && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-white p-4 text-sm leading-7 text-navy"
            >
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-secondary hover:bg-navy/5"
                aria-label="بستن پیام"
              >
                ×
              </button>
            </div>
          )}

          <section aria-labelledby="today-title">
            <div className="flex items-center justify-between gap-3">
              <h1 id="today-title" className="text-lg font-black text-navy">
                خلاصهٔ امروز
              </h1>
              <span className="text-xs text-secondary">{jalaliLabel(today)}</span>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-navy/10 bg-white p-5">
                <p className="text-xs text-secondary">سود خالص امروز</p>
                <p className="tnum mt-3 text-2xl font-black text-navy">{toman(net(todayEntry))}</p>
                <p className="mt-2 text-xs text-secondary">درآمدها پس از کسر هزینه‌ها</p>
              </div>
              <div className="rounded-2xl bg-navy p-5 text-white">
                <p className="text-xs text-white/65">سود کسب‌وکار امروز</p>
                <p className="tnum mt-3 text-2xl font-black">{toman(income(todayEntry))}</p>
                <p className="mt-2 text-xs text-white/55">مجموع درآمدهای ثبت‌شده</p>
              </div>
            </div>
          </section>

          <TrendChart
            points={chartPoints}
            period={chartPeriod}
            onPeriodChange={setChartPeriod}
            hasEntries={entries.length > 0}
          />

          <section className="rounded-2xl border border-navy/10 bg-white p-5 sm:p-6" aria-labelledby="list-title">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="list-title" className="text-base font-black text-navy">
                  {listPeriod === 'روزانه' ? 'جدول روزانه' : `گزارش ${listPeriod}`}
                </h2>
                <p className="mt-1 text-xs text-secondary">
                  {listPeriod === 'روزانه'
                    ? 'اطلاعات روزانهٔ ثبت‌شده در حساب ابری'
                    : 'جمع‌بندی خودکار بر اساس داده‌های روزانه'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openForm(today)}
                className="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white transition-colors hover:bg-deep"
              >
                ＋ ثبت امروز
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-navy/10 py-4">
              <div className="flex flex-wrap gap-1 rounded-xl bg-primary/5 p-1" role="group" aria-label="بازهٔ جدول">
                {PERIODS.map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => {
                      setListPeriod(period);
                      setExpanded(null);
                    }}
                    aria-pressed={listPeriod === period}
                    className={`min-h-9 rounded-lg px-3 text-xs transition-colors ${
                      listPeriod === period
                        ? 'bg-white font-black text-primary'
                        : 'text-secondary hover:text-navy'
                    }`}
                  >
                    {period}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
                <span className="text-secondary">
                  کل درآمد ثبت‌شده:{' '}
                  <strong className="tnum text-navy">{toman(allIncome)}</strong>
                </span>
                <span className="text-secondary">
                  کل هزینهٔ ثبت‌شده:{' '}
                  <strong className="tnum text-navy">{toman(allExpenses)}</strong>
                </span>
              </div>
            </div>

            {listRows.length === 0 ? (
              <div className="mt-6 rounded-xl bg-primary/[0.03] p-8 text-center">
                <p className="text-base font-black text-navy">هنوز اطلاعاتی ثبت نشده</p>
                <p className="mt-2 text-sm leading-7 text-secondary">
                  با ثبت اطلاعات امروز، گزارش‌های هفتگی، ماهانه و سالانه به‌صورت خودکار ساخته می‌شوند.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {listRows.map((row) => {
                  const open = expanded === row.id;
                  const rowNet = net(row.entry);
                  return (
                    <li key={row.id} className="overflow-hidden rounded-xl border border-navy/10">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExpanded(open ? null : row.id)}
                          aria-expanded={open}
                          className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-right hover:bg-primary/[0.03]"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-black text-navy">{row.label}</span>
                            <span className="mt-1 block text-[11px] text-secondary">
                              {row.cloud ? 'مشاهده و ویرایش' : `${listPeriod} · ${toPersianDigits(row.id)}`}
                            </span>
                          </span>
                          <span className="rounded-lg bg-primary/5 px-3 py-2 text-xs">
                            <span className="block text-[10px] text-secondary">سود خالص</span>
                            <span className="tnum font-black text-navy">{toman(rowNet)}</span>
                          </span>
                        </button>
                        {row.cloud && (
                          <div className="flex items-center gap-1 pl-2">
                            <button
                              type="button"
                              onClick={() => openForm(row.date)}
                              className="min-h-9 rounded-lg px-2.5 text-xs font-bold text-primary hover:bg-primary/5"
                            >
                              ویرایش
                            </button>
                            <button
                              type="button"
                              onClick={() => row.cloud && void handleDelete(row.cloud)}
                              disabled={deletingDate === row.date}
                              className="min-h-9 rounded-lg px-2.5 text-xs font-bold text-secondary hover:bg-navy/5 disabled:opacity-50"
                            >
                              حذف
                            </button>
                          </div>
                        )}
                      </div>

                      {open && (
                        <div className="border-t border-navy/10 px-4 pb-4 pt-2">
                          <dl className="divide-y divide-navy/[0.06] text-xs">
                            {detailRows(row.entry).map(([label, value], index) => (
                              <div
                                key={`${label}-${index}`}
                                className={`flex items-center justify-between gap-4 py-2.5 ${
                                  index >= 10 ? 'font-black text-navy' : 'text-secondary'
                                }`}
                              >
                                <dt>{label}</dt>
                                <dd className="tnum text-navy">{toman(value)}</dd>
                              </div>
                            ))}
                          </dl>

                          {(row.entry.shopExpense.length > 0 || row.entry.profit.length > 0) && (
                            <div className="mt-3 rounded-xl bg-primary/[0.04] p-3.5">
                              {row.entry.shopExpense.length > 0 && (
                                <>
                                  <p className="text-xs font-black text-navy">نام خرج‌های کسب‌وکار</p>
                                  <ul className="mt-1 text-xs">
                                    {row.entry.shopExpense.map((item, index) => (
                                      <li
                                        key={index}
                                        className="flex items-center justify-between gap-4 border-t border-navy/[0.06] py-2 text-secondary"
                                      >
                                        <span>{item.name || `خرج ${toPersianDigits(index + 1)}`}</span>
                                        <span className="tnum text-navy">{toman(item.amount)}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </>
                              )}
                              {row.entry.profit.length > 0 && (
                                <>
                                  <p
                                    className={`text-xs font-black text-navy ${
                                      row.entry.shopExpense.length > 0 ? 'mt-4' : ''
                                    }`}
                                  >
                                    درآمد و مشتری‌ها
                                  </p>
                                  <ul className="mt-1 text-xs">
                                    {row.entry.profit.map((item, index) => (
                                      <li
                                        key={index}
                                        className="flex items-center justify-between gap-4 border-t border-navy/[0.06] py-2"
                                      >
                                        <span className="text-secondary">
                                          {item.customerFamily || `درآمد ${toPersianDigits(index + 1)}`}
                                          <span className="mr-2 text-[10px] text-secondary/70">
                                            {item.included ? 'محاسبه می‌شود' : 'در محاسبه نیست'}
                                          </span>
                                        </span>
                                        <span
                                          className={`tnum ${item.included ? 'text-navy' : 'text-secondary/60'}`}
                                        >
                                          {toman(item.amount)}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                </>
                              )}
                            </div>
                          )}

                          {row.cloud && (
                            <button
                              type="button"
                              onClick={() => openForm(row.date)}
                              className="mt-3 min-h-10 rounded-xl bg-primary/5 px-4 text-xs font-bold text-primary hover:bg-primary/10"
                            >
                              ویرایش اطلاعات روز
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-navy/10 bg-white p-5 sm:p-6" aria-labelledby="report-title">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="report-title" className="text-base font-black text-navy">
                  گزارش چاپی
                </h2>
                <p className="mt-1 text-xs text-secondary">
                  بازه را انتخاب کنید و گزارش را چاپ کنید یا در پنجرهٔ چاپ به PDF ذخیره کنید.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                disabled={reportEntries.length === 0}
                className="min-h-11 rounded-xl border border-primary px-5 text-sm font-bold text-primary transition-colors hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                چاپ گزارش
              </button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {reportRanges.map((range) => (
                <button
                  key={range.key}
                  type="button"
                  onClick={() => setReportKey(range.key)}
                  aria-pressed={reportKey === range.key}
                  className={`min-h-10 rounded-xl border px-3.5 text-xs transition-colors ${
                    reportKey === range.key
                      ? 'border-primary bg-primary text-white'
                      : 'border-navy/10 text-secondary hover:border-primary hover:text-primary'
                  }`}
                >
                  {range.title}
                </button>
              ))}
            </div>
            <p className="mt-4 text-xs text-secondary">
              بازهٔ «{selectedRange.title}» ({selectedRange.subtitle}):{' '}
              {reportEntries.length > 0
                ? `${toPersianDigits(reportEntries.length)} روز ثبت‌شده`
                : 'اطلاعاتی ثبت نشده است.'}
            </p>
          </section>

          <footer className="pb-4 text-center text-[11px] leading-6 text-secondary">
            اطلاعات مالی این حساب فقط در پایگاه دادهٔ ابری مالیمو ذخیره می‌شود و روی این دستگاه ذخیره نمی‌شود.
          </footer>
        </main>
      </div>

      {/* Printed report (visible only in the browser print dialog) */}
      <section className="print-only p-8 text-ink" aria-hidden>
        <header className="flex items-start justify-between border-b-2 border-primary pb-3">
          <div>
            <h1 className="text-xl font-black text-navy">گزارش مالی {selectedRange.title}</h1>
            <p className="mt-1 text-sm text-secondary">{selectedRange.subtitle}</p>
          </div>
          <BrandMark className="h-12 w-12" />
        </header>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center text-sm">
          <div className="rounded-lg border border-navy/15 p-3">
            <p className="text-xs text-secondary">مجموع درآمد</p>
            <p className="tnum mt-1 font-black">{toman(reportTotal.income)}</p>
          </div>
          <div className="rounded-lg border border-navy/15 p-3">
            <p className="text-xs text-secondary">مجموع هزینه</p>
            <p className="tnum mt-1 font-black">{toman(reportTotal.expense)}</p>
          </div>
          <div className="rounded-lg border border-navy/15 p-3">
            <p className="text-xs text-secondary">سود خالص</p>
            <p className="tnum mt-1 font-black">{toman(reportTotal.net)}</p>
          </div>
        </div>
        <table className="mt-5 w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="border border-navy/15 bg-primary/5 p-2 text-right">تاریخ</th>
              <th className="border border-navy/15 bg-primary/5 p-2">درآمد (تومان)</th>
              <th className="border border-navy/15 bg-primary/5 p-2">هزینه (تومان)</th>
              <th className="border border-navy/15 bg-primary/5 p-2">سود خالص (تومان)</th>
            </tr>
          </thead>
          <tbody>
            {reportEntries.map((entry) => (
              <tr key={entry.date}>
                <td className="border border-navy/15 p-2">{jalaliLabel(entry.date)}</td>
                <td className="tnum border border-navy/15 p-2 text-center">
                  {formatNumber(income(entry) + entry.external)}
                </td>
                <td className="tnum border border-navy/15 p-2 text-center">
                  {formatNumber(expenses(entry))}
                </td>
                <td className="tnum border border-navy/15 p-2 text-center font-bold">
                  {formatNumber(net(entry))}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="border border-navy/15 bg-primary/5 p-2 font-black">جمع بازه</td>
              <td className="tnum border border-navy/15 bg-primary/5 p-2 text-center font-black">
                {formatNumber(reportTotal.income)}
              </td>
              <td className="tnum border border-navy/15 bg-primary/5 p-2 text-center font-black">
                {formatNumber(reportTotal.expense)}
              </td>
              <td className="tnum border border-navy/15 bg-primary/5 p-2 text-center font-black">
                {formatNumber(reportTotal.net)}
              </td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-4 text-center text-xs text-secondary">
          تاریخ تهیهٔ گزارش: {jalaliLabel(today)}
        </p>
      </section>

      {formDate && (
        <EntryForm
          initialDate={formDate}
          entries={entries}
          busy={saving}
          disabled={!online}
          saveError={saveError}
          onClose={closeForm}
          onSave={handleSave}
          onBaseChange={(date, version) => {
            formBaseRef.current = { date, version };
          }}
        />
      )}
    </div>
  );
}
