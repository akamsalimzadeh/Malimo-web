import { toEnglishDigits } from './digits';

export type PhoneResult =
  | { ok: true; e164: string }
  | { ok: false; error: string };

/**
 * Normalize an Iranian mobile number to E.164 (+989xxxxxxxxx).
 * Accepts 09xxxxxxxxx, 9xxxxxxxxx, +989xxxxxxxxx, 00989xxxxxxxxx and
 * Persian/Arabic digits.
 */
export function normalizeIranMobile(input: string): PhoneResult {
  let digits = toEnglishDigits(input).replace(/[\s\-()]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('0098')) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('98') && digits.length === 12) digits = `0${digits.slice(2)}`;
  else if (digits.length === 10 && digits.startsWith('9')) digits = `0${digits}`;

  if (!/^09\d{9}$/.test(digits)) {
    return {
      ok: false,
      error: 'شماره موبایل را با ۰۹ و ۱۱ رقم وارد کنید. مثال: ۰۹۱۲۱۲۳۴۵۶۷',
    };
  }
  return { ok: true, e164: `+98${digits.slice(1)}` };
}

/** Show +989121234567 as ۰۹۱۲ ۱۲۳ ۴۵۶۷ for display. */
export function formatIranMobile(e164: string): string {
  const digits = e164.replace(/\D/g, '');
  if (!digits.startsWith('98') || digits.length !== 12) return e164;
  const local = `0${digits.slice(2)}`;
  const grouped = `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  return grouped.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}
