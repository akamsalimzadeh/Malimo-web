// SMS.ir Verify helper. Server-side only.
// IMPORTANT: endpoint, header, body and template parameter names must be
// confirmed in the authorized SMS.ir panel (Programmers -> API Usage Guide ->
// Introduction and Send Verify) before production use. All values are
// configurable through Edge Function secrets so no code change is needed.

export type SmsResult = {
  ok: boolean;
  providerStatus: number | null;
  messageId: string | null;
};

// Converts an E.164 phone (+989121234567) to the 10 digit national format
// (9121234567) used by the SMS.ir Verify request. Returns null when the
// number is not an Iranian mobile number.
export function toSmsirMobile(phoneE164: string): string | null {
  const digits = phoneE164.replace(/\D/g, '');
  if (digits.startsWith('98') && digits.length === 12 && digits[2] === '9') {
    return digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 11 && digits[1] === '9') {
    return digits.slice(1);
  }
  if (digits.startsWith('9') && digits.length === 10) {
    return digits;
  }
  return null;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '***';
  return `${phone.startsWith('+') ? '+' : ''}${digits.slice(0, 2)}***${digits.slice(-4)}`;
}

export async function sendSmsirVerify(options: {
  mobile: string;
  templateId: string;
  parameters: { name: string; value: string }[];
}): Promise<SmsResult> {
  const apiKey = Deno.env.get('SMSIR_API_KEY');
  const endpoint =
    Deno.env.get('SMSIR_VERIFY_ENDPOINT') ?? 'https://api.sms.ir/v1/send/verify';
  if (!apiKey || !options.templateId) {
    return { ok: false, providerStatus: null, messageId: null };
  }
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({
        mobile: options.mobile,
        templateId: /^\d+$/.test(options.templateId)
          ? Number(options.templateId)
          : options.templateId,
        parameters: options.parameters,
      }),
    });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const record =
      body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
    const providerStatus =
      record && typeof record.status === 'number' ? record.status : null;
    const data =
      record && record.data && typeof record.data === 'object'
        ? (record.data as Record<string, unknown>)
        : null;
    // HTTP 200 alone is not proof of delivery. SMS.ir reports success with
    // status === 1 in the response body.
    const ok = response.ok && providerStatus === 1;
    return {
      ok,
      providerStatus,
      messageId: data && data.messageId != null ? String(data.messageId) : null,
    };
  } catch {
    return { ok: false, providerStatus: null, messageId: null };
  }
}
