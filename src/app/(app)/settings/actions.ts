"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import {
  isValidUsername,
  normalizeUsername,
  usernameToEmail,
} from "@/lib/auth/username";
import { isValidPromptPayId } from "@/lib/promptpay";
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
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/settings");
  revalidatePath("/pos");
  return { ok: true };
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
  await requireRole("owner");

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

  revalidatePath("/settings");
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

  revalidatePath("/settings");
  return { ok: true };
}

export async function resetUserPasswordAction(
  targetUserId: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  await requireRole("owner");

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

  return { ok: true };
}
