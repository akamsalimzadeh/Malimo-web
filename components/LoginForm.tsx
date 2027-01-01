'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import BrandMark from '@/components/BrandMark';
import { toPersianDigits } from '@/lib/digits';
import { normalizeIranMobile } from '@/lib/phone';
import { createClient } from '@/lib/supabase/client';

type Step = 'method' | 'otp';

function authErrorMessage(message?: string): string {
  const text = (message ?? '').toLowerCase();
  if (text.includes('rate') || text.includes('security') || text.includes('too many')) {
    return 'درخواست‌های زیادی فرستاده شد. کمی صبر کنید و دوباره تلاش کنید.';
  }
  if (text.includes('invalid') || text.includes('expired') || text.includes('token')) {
    return 'کد واردشده درست نیست یا منقضی شده است. کد تازه بگیرید.';
  }
  if (text.includes('phone')) {
    return 'شمارهٔ موبایل پذیرفته نشد. شماره را بررسی کنید.';
  }
  if (text.includes('sms') || text.includes('hook')) {
    return 'ارسال پیامک در این لحظه ممکن نشد. کمی بعد دوباره تلاش کنید.';
  }
  return 'انجام این کار ممکن نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.';
}

export default function LoginForm({
  nextPath,
  configured,
  oauthFailed,
}: {
  nextPath: string;
  configured: boolean;
  oauthFailed: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('method');
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneE164, setPhoneE164] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    oauthFailed ? 'ورود با گوگل کامل نشد. دوباره تلاش کنید.' : null,
  );
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function handleGoogle() {
    if (!configured || busy) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (oauthError) {
        setError(authErrorMessage(oauthError.message));
        setBusy(false);
      }
    } catch {
      setError('سرویس ورود در دسترس نیست. کمی بعد دوباره تلاش کنید.');
      setBusy(false);
    }
  }

  async function handleSendOtp(event?: FormEvent) {
    event?.preventDefault();
    if (!configured || busy) return;
    const normalized = normalizeIranMobile(phoneInput);
    if (!normalized.ok) {
      setError(normalized.error);
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const supabase = createClient();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        phone: normalized.e164,
        options: { shouldCreateUser: true },
      });
      if (otpError) {
        setError(authErrorMessage(otpError.message));
        return;
      }
      setPhoneE164(normalized.e164);
      setStep('otp');
      setOtp('');
      setCooldown(60);
      setInfo('کد یک‌بار مصرف به شمارهٔ شما پیامک شد. کد ۶ رقمی را وارد کنید.');
    } catch {
      setError('ارسال پیامک ممکن نشد. اتصال اینترنت را بررسی کنید.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(event: FormEvent) {
    event.preventDefault();
    if (!configured || busy) return;
    const token = otp.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^0-9]/g, '');
    if (token.length < 6) {
      setError('کد ۶ رقمی پیامک‌شده را کامل وارد کنید.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        phone: phoneE164,
        token,
        type: 'sms',
      });
      if (verifyError) {
        setError(authErrorMessage(verifyError.message));
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch {
      setError('بررسی کد ممکن نشد. اتصال اینترنت را بررسی کنید.');
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    'w-full rounded-xl border border-navy/15 bg-white px-4 py-3 text-sm text-ink placeholder:text-secondary/60 focus:border-primary focus:outline-none';

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[0.9fr_1.1fr]">
      {/* Brand panel */}
      <aside className="hidden flex-col justify-between bg-navy p-12 text-white lg:flex">
        <Link href="/" className="flex items-center gap-3 rounded-lg">
          <BrandMark className="h-11 w-11" />
          <span>
            <span className="block text-xl font-black">مالیمو</span>
            <span className="block text-xs text-white/60">پلتفرم مدیریت مالی</span>
          </span>
        </Link>
        <div>
          <p className="text-3xl font-black leading-[1.5]">
            دفتر مالی شما،
            <br />
            روی گوشی و وب
          </p>
          <p className="mt-5 max-w-sm text-sm leading-8 text-white/70">
            با یک حساب کاربری، اطلاعات مالی‌تان در گوشی و وب یکسان است. هر حساب فقط به اطلاعات خودش دسترسی دارد.
          </p>
        </div>
        <p className="text-xs text-white/50">حساب مهمان فقط در برنامهٔ موبایل در دسترس است.</p>
      </aside>

      {/* Form panel */}
      <main className="flex flex-col items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-8 inline-flex items-center gap-3 rounded-lg lg:hidden">
            <BrandMark className="h-10 w-10" />
            <span className="text-lg font-black text-navy">مالیمو</span>
          </Link>

          <h1 className="text-2xl font-black text-navy">ورود یا ساخت حساب</h1>
          <p className="mt-3 text-sm leading-7 text-secondary">
            با گوگل یا شمارهٔ موبایل وارد شوید. اگر حساب ندارید، همین صفحه حساب می‌سازد.
          </p>

          {!configured && (
            <p
              role="status"
              className="mt-6 rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm leading-7 text-navy"
            >
              سرویس ورود هنوز پیکربندی نشده است. مدیر سایت باید متغیرهای Supabase را تنظیم کند.
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="mt-6 rounded-xl border border-navy/20 bg-navy/5 p-4 text-sm leading-7 text-navy"
            >
              {error}
            </p>
          )}
          {info && !error && (
            <p
              role="status"
              className="mt-6 rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm leading-7 text-navy"
            >
              {info}
            </p>
          )}

          {step === 'method' ? (
            <div className="mt-8 space-y-7">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={!configured || busy}
                className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-navy/15 bg-white px-5 text-sm font-bold text-navy transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
                  <path fill="#1E63E9" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.3 3-7.4Z" />
                  <path fill="#0D47A1" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
                  <path fill="#627182" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" />
                  <path fill="#1B2B3A" d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.4 3-4 5.6-4Z" />
                </svg>
                ادامه با گوگل
              </button>

              <div className="flex items-center gap-4 text-xs text-secondary">
                <span className="h-px flex-1 bg-navy/10" aria-hidden />
                یا با شمارهٔ موبایل
                <span className="h-px flex-1 bg-navy/10" aria-hidden />
              </div>

              <form onSubmit={handleSendOtp} className="space-y-3" noValidate>
                <label htmlFor="phone" className="block text-sm font-bold text-navy">
                  شمارهٔ موبایل
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  dir="ltr"
                  placeholder="۰۹۱۲۱۲۳۴۵۶۷"
                  value={phoneInput}
                  onChange={(event) => setPhoneInput(event.target.value)}
                  className={`${inputClass} text-left`}
                  disabled={!configured || busy}
                />
                <button
                  type="submit"
                  disabled={!configured || busy}
                  className="min-h-12 w-full rounded-xl bg-primary px-5 text-sm font-bold text-white transition-colors hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'در حال ارسال…' : 'ارسال کد یک‌بار مصرف'}
                </button>
              </form>
            </div>
          ) : (
            <form onSubmit={handleVerify} className="mt-8 space-y-3" noValidate>
              <label htmlFor="otp" className="block text-sm font-bold text-navy">
                کد ۶ رقمی پیامک‌شده
              </label>
              <p className="text-xs text-secondary">
                شماره: {toPersianDigits(phoneE164.replace('+98', '0'))}
              </p>
              <input
                id="otp"
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                maxLength={8}
                placeholder="۱۲۳۴۵۶"
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                className={`${inputClass} text-left text-lg tracking-[0.4em]`}
                disabled={busy}
              />
              <button
                type="submit"
                disabled={!configured || busy}
                className="min-h-12 w-full rounded-xl bg-primary px-5 text-sm font-bold text-white transition-colors hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? 'در حال بررسی…' : 'ورود به حساب'}
              </button>
              <div className="flex items-center justify-between gap-3 pt-2 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setStep('method');
                    setError(null);
                    setInfo(null);
                  }}
                  className="rounded-lg px-2 py-1 font-bold text-primary hover:bg-primary/5"
                >
                  ویرایش شماره
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendOtp()}
                  disabled={busy || cooldown > 0}
                  className="rounded-lg px-2 py-1 text-secondary hover:bg-navy/5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cooldown > 0
                    ? `ارسال دوباره تا ${toPersianDigits(cooldown)} ثانیه`
                    : 'ارسال دوبارهٔ کد'}
                </button>
              </div>
            </form>
          )}

          <section id="policy" className="mt-10 rounded-xl border border-navy/10 p-5">
            <h2 className="text-sm font-black text-navy">سیاست نگهداری حساب</h2>
            <p className="mt-2 text-xs leading-6 text-secondary">
              اگر ۳۰ روز متوالی وارد حساب نشوید، حساب و داده‌های ابری شما برای حذف برنامه‌ریزی می‌شود و ۱۵ روز پیش از آن یک هشدار فرستاده می‌شود. با ورود دوباره پیش از موعد حذف، برنامهٔ حذف لغو می‌شود. این سیاست تا زمان فعال‌سازی رسمی، حذفی انجام نمی‌دهد.
            </p>
          </section>

          <p className="mt-6 text-center text-xs text-secondary">
            <Link href="/" className="text-primary hover:underline">
              بازگشت به صفحهٔ اصلی
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
