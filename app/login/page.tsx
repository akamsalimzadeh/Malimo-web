import type { Metadata } from 'next';

import LoginForm from '@/components/LoginForm';

export const metadata: Metadata = {
  title: 'ورود یا ثبت‌نام',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextParam = typeof params.next === 'string' ? params.next : '/dashboard';
  const nextPath =
    nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/dashboard';
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

  return (
    <LoginForm
      nextPath={nextPath}
      configured={configured}
      oauthFailed={params.error === 'oauth'}
    />
  );
}
