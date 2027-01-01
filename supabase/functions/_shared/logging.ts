// Server-side logging helpers for Edge Functions. Never log OTP codes.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

export function createServiceClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function logSmsDelivery(entry: {
  purpose: 'otp' | 'inactivity_warning';
  phoneMasked: string;
  status: 'sent' | 'failed';
  providerStatus: number | null;
}): Promise<void> {
  try {
    const service = createServiceClient();
    if (!service) return;
    await service.from('sms_delivery_logs').insert({
      purpose: entry.purpose,
      phone_masked: entry.phoneMasked,
      status: entry.status,
      provider_status: entry.providerStatus,
    });
  } catch {
    // Logging must never block or fail the SMS flow.
  }
}

export async function logAccountEvent(entry: {
  userId: string;
  eventType: string;
  channel?: 'sms' | 'email';
  status: 'ok' | 'failed' | 'skipped';
  detail?: string;
}): Promise<void> {
  try {
    const service = createServiceClient();
    if (!service) return;
    await service.from('account_events').insert({
      user_id: entry.userId,
      event_type: entry.eventType,
      channel: entry.channel ?? null,
      status: entry.status,
      detail: entry.detail ?? null,
    });
  } catch {
    // Logging must never block the lifecycle flow.
  }
}
