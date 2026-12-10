"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { writeServerAuditLog } from "@/lib/audit-server";
import {
  isValidUsername,
  normalizeUsername,
  usernameToEmail,
} from "@/lib/auth/username";
import { isValidPromptPayId } from "@/lib/promptpay";
import { pushLineMessage } from "@/lib/line";
import { hasServiceRoleKey } from "@/lib/supabase/env";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

const storeSettingsSchema = z.object({
  storeName: z.string().trim().min(1, "กรุณากรอกชื่อร้าน").max(80),
  promptpayId: z.string().trim().max(20).optional(),
  promptpayName: z.string().trim().max(80).optional(),
  bankQrUrl: z.string().url().nullable().optional(),
});

export async function updateStoreSettingsAction(
  input: z.infer<typeof storeSettingsSchema>
): Promise<{ ok: boolean; error?: string }> {
  await requireRole("owner");

  const parsed = storeSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลร้านค้าไม่ถูกต้อง",
    };
  }

  const cleanPromptPay = (parsed.data.promptpayId ?? "").replace(/\D/g, "");
  if (cleanPromptPay && !isValidPromptPayId(cleanPromptPay)) {
    return {
      ok: false,
      error: "เลขพร้อมเพย์ต้องเป็นเบอร์มือถือ 10 หลัก หรือเลข 13 หลัก",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("store_settings")
    .update({
      store_name: parsed.data.storeName,
      promptpay_id: cleanPromptPay || null,
      promptpay_name: parsed.data.promptpayName?.trim() || null,
      bank_qr_url: parsed.data.bankQrUrl ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/settings");
  revalidatePath("/pos");
  revalidatePath("/reports");
  return { ok: true };
}

const lineSettingsSchema = z.object({
  lineChannelToken: z.string().trim().max(500),
  lineTargetId: z.string().trim().max(120),
  autoLineSummaryEnabled: z.boolean().optional(),
});

export async function updateLineSettingsAction(
  input: z.infer<typeof lineSettingsSchema>
): Promise<{ ok: boolean; error?: string }> {
  await requireRole("owner");

  const parsed = lineSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "ข้อมูล LINE ไม่ถูกต้อง" };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("store_integrations").upsert({
    id: 1,
    line_channel_token: parsed.data.lineChannelToken || null,
    line_target_id: parsed.data.lineTargetId || null,
    auto_line_summary_enabled: parsed.data.autoLineSummaryEnabled ?? false,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/settings");
  revalidatePath("/reports");
  return { ok: true };
}

export async function testLineMessageAction(
  token: string,
  targetId: string
): Promise<{ ok: boolean; error?: string }> {
  await requireRole("owner");
  return pushLineMessage(
    token,
    targetId,
    "ทดสอบการเชื่อมต่อ ClothPOS สำเร็จ! ระบบพร้อมส่งสรุปยอดขายประจำวันเข้า LINE แล้ว"
  );
}

const createAccountSchema = z.object({
  username: z.string().trim().min(3, "ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร"),
  displayName: z.string().trim().min(1, "กรุณากรอกชื่อที่แสดง").max(60),
  password: z.string().min(6, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร"),
  role: z.enum(["staff", "owner"]),
});

export async function createUserAccountAction(
  input: z.infer<typeof createAccountSchema>
): Promise<{ ok: boolean; error?: string }> {
  const owner = await requireRole("owner");

  if (!hasServiceRoleKey()) {
    return { ok: false, error: "ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY" };
  }

  const parsed = createAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลบัญชีไม่ถูกต้อง",
    };
  }

  const username = normalizeUsername(parsed.data.username);
  if (!isValidUsername(username)) {
    return {
      ok: false,
      error:
        "ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษพิมพ์เล็ก ตัวเลข หรือ _ . - (3-32 ตัวอักษร)",
    };
  }

  const admin = createAdminClient();
  const email = usernameToEmail(username);

  const { data: userData, error: createError } =
    await admin.auth.admin.createUser({
      email,
      password: parsed.data.password,
      email_confirm: true,
    });

  if (createError || !userData.user) {
    return {
      ok: false,
      error: createError?.message ?? "ไม่สามารถสร้างบัญชีผู้ใช้ได้ (ชื่ออาจซ้ำ)",
    };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: userData.user.id,
    username,
    display_name: parsed.data.displayName,
    role: parsed.data.role,
    is_active: true,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(userData.user.id);
    return { ok: false, error: "ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว" };
  }

  await writeServerAuditLog(
    admin,
    owner,
    "account_create",
    `สร้างบัญชี @${username} (${parsed.data.displayName} · ${parsed.data.role === "owner" ? "เจ้าของร้าน" : "พนักงาน"})`,
    { target_user_id: userData.user.id, username, role: parsed.data.role }
  );

  revalidatePath("/settings");
  revalidatePath("/reports/audit");
  return { ok: true };
}

export async function toggleUserActiveAction(
  targetUserId: string,
  nextActive: boolean
): Promise<{ ok: boolean; error?: string }> {
  const owner = await requireRole("owner");

  if (owner.id === targetUserId && !nextActive) {
    return { ok: false, error: "ไม่สามารถระงับบัญชีตัวเองได้" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: nextActive })
    .eq("id", targetUserId);

  if (error) {
    return { ok: false, error: error.message };
  }

  await writeServerAuditLog(
    supabase,
    owner,
    "account_toggle",
    `${nextActive ? "เปิดใช้งาน" : "ระงับใช้งาน"}บัญชีผู้ใช้`,
    { target_user_id: targetUserId, is_active: nextActive }
  );

  revalidatePath("/settings");
  revalidatePath("/reports/audit");
  return { ok: true };
}

export async function resetUserPasswordAction(
  targetUserId: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const owner = await requireRole("owner");

  if (!hasServiceRoleKey()) {
    return { ok: false, error: "ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY" };
  }

  if (newPassword.length < 6) {
    return { ok: false, error: "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร" };
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(targetUserId, {
    password: newPassword,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  await writeServerAuditLog(
    admin,
    owner,
    "account_password_reset",
    "รีเซ็ตรหัสผ่านบัญชีผู้ใช้",
    { target_user_id: targetUserId }
  );
  revalidatePath("/reports/audit");

  return { ok: true };
}
