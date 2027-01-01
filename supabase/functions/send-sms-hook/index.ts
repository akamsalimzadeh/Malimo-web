// Supabase Auth Send SMS Hook -> SMS.ir Verify.
// Configure in Supabase Dashboard -> Authentication -> Hooks -> Send SMS.
// Secrets: SEND_SMS_HOOK_SECRET (v1,whsec_...), SMSIR_API_KEY,
// SMSIR_OTP_TEMPLATE_ID, SMSIR_OTP_PARAMETER_NAME (from the SMS.ir panel),
// optional SMSIR_VERIFY_ENDPOINT.
import { Webhook } from 'npm:standardwebhooks@1.0.0';
import { maskPhone, sendSmsirVerify, toSmsirMobile } from '../_shared/smsir.ts';
import { logSmsDelivery } from '../_shared/logging.ts';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function hookError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: { http_code: status, message } }), {
    status,
    headers: JSON_HEADERS,
  });
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') {
    return hookError(405, 'Method not allowed');
  }

  const secret = Deno.env.get('SEND_SMS_HOOK_SECRET');
  if (!secret) {
    return hookError(500, 'SMS hook is not configured');
  }

  let payload: { user?: { phone?: string }; sms?: { otp?: string } };
  try {
    const raw = await request.text();
    const headers = Object.fromEntries(request.headers.entries());
    payload = new Webhook(secret).verify(raw, headers) as typeof payload;
  } catch {
    return hookError(401, 'Invalid webhook signature');
  }

  const phone = payload.user?.phone;
  const otp = payload.sms?.otp;
  if (!phone || !otp) {
    return hookError(400, 'Missing phone or OTP');
  }

  const mobile = toSmsirMobile(phone);
  if (!mobile) {
    return hookError(400, 'Unsupported phone number');
  }

  const templateId = Deno.env.get('SMSIR_OTP_TEMPLATE_ID');
  const parameterName = Deno.env.get('SMSIR_OTP_PARAMETER_NAME');
  if (!templateId || !parameterName) {
    return hookError(500, 'SMS template is not configured');
  }

  const result = await sendSmsirVerify({
    mobile,
    templateId,
    parameters: [{ name: parameterName, value: otp }],
  });

  // Delivery result only. Never store or log the OTP itself.
  await logSmsDelivery({
    purpose: 'otp',
    phoneMasked: maskPhone(phone),
    status: result.ok ? 'sent' : 'failed',
    providerStatus: result.providerStatus,
  });

  if (!result.ok) {
    return hookError(500, 'SMS delivery failed');
  }

  return new Response('{}', { status: 200, headers: JSON_HEADERS });
});
