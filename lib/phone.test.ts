import { describe, expect, it } from 'vitest';

import { formatIranMobile, normalizeIranMobile } from './phone';

describe('normalizeIranMobile', () => {
  it('accepts common Iranian mobile formats', () => {
    expect(normalizeIranMobile('09121234567')).toEqual({ ok: true, e164: '+989121234567' });
    expect(normalizeIranMobile('۰۹۱۲۱۲۳۴۵۶۷')).toEqual({ ok: true, e164: '+989121234567' });
    expect(normalizeIranMobile('+98 912 123 4567')).toEqual({ ok: true, e164: '+989121234567' });
    expect(normalizeIranMobile('00989121234567')).toEqual({ ok: true, e164: '+989121234567' });
    expect(normalizeIranMobile('9121234567')).toEqual({ ok: true, e164: '+989121234567' });
  });

  it('rejects invalid numbers', () => {
    expect(normalizeIranMobile('12345').ok).toBe(false);
    expect(normalizeIranMobile('08121234567').ok).toBe(false);
    expect(normalizeIranMobile('091212345678').ok).toBe(false);
  });
});

describe('formatIranMobile', () => {
  it('formats E.164 as Persian local digits', () => {
    expect(formatIranMobile('+989121234567')).toBe('۰۹۱۲ ۱۲۳ ۴۵۶۷');
  });
});
