'use server';

import { revalidatePath } from 'next/cache';

import type { AdminActionResult } from '@/lib/admin-types';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getAuthorizedContext() {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return { ok: false as const, error: 'پیکربندی سرور کامل نیست.' };
  }

  const { data, error } = await supabase.auth.getClaims();
  const actorId = data?.claims?.sub;
  if (error || typeof actorId !== 'string') {
    return { ok: false as const, error: 'نشست شما معتبر نیست. دوباره وارد شوید.' };
  }

  // Admin status is checked against the server-managed admin_users table.
  const { data: adminRow } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', actorId)
    .maybeSingle();
  if (!adminRow) {
    return { ok: false as const, error: 'دسترسی مدیر ندارید.' };
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { ok: false as const, error: 'کلید سرور Supabase تنظیم نشده است.' };
  }
  return { ok: true as const, actorId, admin };
}

async function writeAudit(
  admin: ReturnType<typeof createAdminClient>,
  actorId: string,
  action: 'suspend_user' | 'reactivate_user' | 'delete_user',
  targetId: string,
) {
  await admin.from('admin_audit_logs').insert({
    actor_id: actorId,
    action,
    target_user_id: targetId,
    detail: { source: 'admin_dashboard' },
  });
}

async function checkTarget(
  admin: ReturnType<typeof createAdminClient>,
  actorId: string,
  targetId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!UUID_RE.test(targetId)) {
    return { ok: false, error: 'شناسهٔ کاربر نامعتبر است.' };
  }
  if (targetId === actorId) {
    return { ok: false, error: 'نمی‌توانید این عملیات را روی حساب خودتان انجام دهید.' };
  }
  const { data: targetAdmin } = await admin
    .from('admin_users')
    .select('user_id')
    .eq('user_id', targetId)
    .maybeSingle();
  if (targetAdmin) {
    return { ok: false, error: 'حساب‌های مدیر را نمی‌توان تعلیق یا حذف کرد.' };
  }
  const { data: userData, error: userError } = await admin.auth.admin.getUserById(targetId);
  if (userError || !userData.user) {
    return { ok: false, error: 'کاربر پیدا نشد.' };
  }
  return { ok: true };
}

export async function suspendUser(targetId: string): Promise<AdminActionResult> {
  const context = await getAuthorizedContext();
  if (!context.ok) return { ok: false, error: context.error };
  const { admin, actorId } = context;

  const target = await checkTarget(admin, actorId, targetId);
  if (!target.ok) return { ok: false, error: target.error };

  // Ban for the maximum practical duration. A ban blocks new sign-ins and
  // refresh tokens; existing access tokens expire with the normal JWT TTL.
  const { error: banError } = await admin.auth.admin.updateUserById(targetId, {
    ban_duration: '876000h',
  });
  if (banError) return { ok: false, error: 'تعلیق حساب انجام نشد.' };

  const now = new Date().toISOString();
  const { error: profileError } = await admin
    .from('profiles')
    .update({ suspended_at: now, updated_at: now })
    .eq('id', targetId);
  if (profileError) return { ok: false, error: 'ثبت وضعیت تعلیق انجام نشد.' };

  await writeAudit(admin, actorId, 'suspend_user', targetId);
  revalidatePath('/admin');
  return { ok: true, message: 'حساب معلق شد و ورود دوبارهٔ آن مسدود است.' };
}

export async function reactivateUser(targetId: string): Promise<AdminActionResult> {
  const context = await getAuthorizedContext();
  if (!context.ok) return { ok: false, error: context.error };
  const { admin, actorId } = context;

  if (!UUID_RE.test(targetId)) return { ok: false, error: 'شناسهٔ کاربر نامعتبر است.' };
  const { data: targetAdmin } = await admin
    .from('admin_users')
    .select('user_id')
    .eq('user_id', targetId)
    .maybeSingle();
  if (targetAdmin) return { ok: false, error: 'این حساب مدیر است و نیازی به فعال‌سازی ندارد.' };

  const { error: unbanError } = await admin.auth.admin.updateUserById(targetId, {
    ban_duration: 'none',
  });
  if (unbanError) return { ok: false, error: 'فعال‌سازی حساب انجام نشد.' };

  const now = new Date().toISOString();
  const { error: profileError } = await admin
    .from('profiles')
    .update({ suspended_at: null, updated_at: now })
    .eq('id', targetId);
  if (profileError) return { ok: false, error: 'ثبت وضعیت فعال‌سازی انجام نشد.' };

  await writeAudit(admin, actorId, 'reactivate_user', targetId);
  revalidatePath('/admin');
  return { ok: true, message: 'حساب دوباره فعال شد.' };
}

export async function deleteUserAccount(targetId: string): Promise<AdminActionResult> {
  const context = await getAuthorizedContext();
  if (!context.ok) return { ok: false, error: context.error };
  const { admin, actorId } = context;

  const target = await checkTarget(admin, actorId, targetId);
  if (!target.ok) return { ok: false, error: target.error };

  // Deletes the Auth user. Foreign-key cascades remove the profile, entries
  // and all child financial rows. The admin audit log has no foreign key to
  // Auth users, so it stays as the audit record.
  const { error: deleteError } = await admin.auth.admin.deleteUser(targetId);
  if (deleteError) return { ok: false, error: 'حذف حساب انجام نشد.' };

  await writeAudit(admin, actorId, 'delete_user', targetId);
  revalidatePath('/admin');
  return { ok: true, message: 'حساب و همهٔ داده‌های مالی وابسته حذف شد.' };
}
