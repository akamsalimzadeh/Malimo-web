import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import BrandMark from '@/components/BrandMark';
import DashboardClient from '@/components/DashboardClient';
import { todayISO } from '@/lib/analytics';
import {
  ENTRY_SELECT,
  mapRowToCloudEntry,
  type CloudEntry,
  type EntryRow,
} from '@/lib/entries';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'داشبورد' };
export const dynamic = 'force-dynamic';

function PlainCard({ title, body }: { title: string; body: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-primary/5 px-5">
      <div className="w-full max-w-md rounded-2xl border border-navy/10 bg-white p-8 text-center">
        <BrandMark className="mx-auto h-12 w-12" />
        <h1 className="mt-5 text-xl font-black text-navy">{title}</h1>
        <p className="mt-3 text-sm leading-7 text-secondary">{body}</p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-bold text-white hover:bg-deep"
        >
          بازگشت به صفحهٔ اصلی
        </Link>
      </div>
    </main>
  );
}

export default async function DashboardPage() {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return (
      <PlainCard
        title="سرویس ابری پیکربندی نشده است"
        body="برای استفاده از داشبورد، متغیرهای Supabase باید در تنظیمات میزبان تنظیم شوند."
      />
    );
  }

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (claimsError || !claims || typeof claims.sub !== 'string') {
    redirect('/login?next=/dashboard');
  }
  const uid = claims.sub;

  const { data: guardProfile } = await supabase
    .from('profiles')
    .select('suspended_at')
    .eq('id', uid)
    .maybeSingle();
  if (guardProfile?.suspended_at) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-primary/5 px-5">
        <div className="w-full max-w-md rounded-2xl border border-navy/10 bg-white p-8 text-center">
          <BrandMark className="mx-auto h-12 w-12" />
          <h1 className="mt-5 text-xl font-black text-navy">حساب شما موقتاً معلق است</h1>
          <p className="mt-3 text-sm leading-7 text-secondary">
            دسترسی به اطلاعات مالی برای این حساب متوقف شده است. برای پیگیری با پشتیبانی مالیمو تماس بگیرید.
          </p>
          <form action="/auth/signout" method="post" className="mt-6">
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white hover:bg-deep"
            >
              خروج از حساب
            </button>
          </form>
        </div>
      </main>
    );
  }

  // Trusted server-side activity time. Also cancels a pending inactivity
  // deletion when the user returns after a warning.
  await supabase.rpc('touch_activity');

  const [{ data: rows, error: entriesError }, { data: adminRow }] = await Promise.all([
    supabase.from('entries').select(ENTRY_SELECT).order('entry_date', { ascending: false }),
    supabase.from('admin_users').select('user_id').eq('user_id', uid).maybeSingle(),
  ]);

  const initialEntries: CloudEntry[] = ((rows ?? []) as unknown as EntryRow[]).map(
    mapRowToCloudEntry,
  );
  const userLabel =
    typeof claims.email === 'string' && claims.email
      ? claims.email
      : typeof claims.phone === 'string' && claims.phone
        ? claims.phone
        : 'حساب مالیمو';

  return (
    <DashboardClient
      userId={uid}
      userLabel={userLabel}
      isAdmin={Boolean(adminRow)}
      initialEntries={initialEntries}
      today={todayISO()}
      initialLoadError={
        entriesError ? 'خواندن اطلاعات از فضای ابری ممکن نشد. اتصال را بررسی کنید.' : null
      }
    />
  );
}
