"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { hasServiceRoleKey, isSupabaseConfigured } from "@/lib/supabase/env";
import {
  isValidUsername,
  normalizeUsername,
  usernameToEmail,
} from "@/lib/auth/username";
import { isValidPromptPayId } from "@/lib/promptpay";

const setupSchema = z.object({
  storeName: z.string().trim().min(1, "กรุณากรอกชื่อร้าน").max(80),
  promptpayId: z.string().trim().optional(),
  displayName: z.string().trim().min(1, "กรุณากรอกชื่อ-นามสกุล").max(60),
  username: z.string().trim().min(3, "ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร"),
  password: z.string().min(6, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร"),
});

export interface SetupActionState {
  error: string | null;
}

export async function setupOwnerAction(
  _prevState: SetupActionState,
  formData: FormData
): Promise<SetupActionState> {
  if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
    return {
      error: "กรุณาตั้งค่า SUPABASE_SERVICE_ROLE_KEY ใน .env.local ก่อน",
    };
  }

  const parsed = setupSchema.safeParse({
    storeName: formData.get("storeName"),
    promptpayId: formData.get("promptpayId") ?? "",
    displayName: formData.get("displayName"),
    username: formData.get("username"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" };
  }

  const username = normalizeUsername(parsed.data.username);
  if (!isValidUsername(username)) {
    return {
      error:
        "ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษพิมพ์เล็ก ตัวเลข หรือ _ . - (3-32 ตัวอักษร)",
    };
  }

  const promptpayRaw = (parsed.data.promptpayId ?? "").replace(/\D/g, "");
  if (promptpayRaw && !isValidPromptPayId(promptpayRaw)) {
    return {
      error: "เลขพร้อมเพย์ต้องเป็นเบอร์มือถือ 10 หลัก หรือเลข 13 หลัก",
    };
  }

  const admin = createAdminClient();
  const { count } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true });

  if ((count ?? 0) > 0) {
    redirect("/login");
  }

  const email = usernameToEmail(username);
  const { data: userData, error: createUserError } =
    await admin.auth.admin.createUser({
      email,
      password: parsed.data.password,
      email_confirm: true,
    });

  if (createUserError || !userData.user) {
    return {
      error: createUserError?.message ?? "ไม่สามารถสร้างบัญชีผู้ใช้ได้",
    };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: userData.user.id,
    username,
    display_name: parsed.data.displayName,
    role: "owner",
    is_active: true,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(userData.user.id);
    return {
      error: `ไม่สามารถบันทึกโปรไฟล์เจ้าของร้านได้: ${profileError.message}`,
    };
  }

  const { error: settingsError } = await admin.from("store_settings").upsert({
    id: 1,
    store_name: parsed.data.storeName,
    promptpay_id: promptpayRaw || null,
    updated_at: new Date().toISOString(),
  });

  if (settingsError) {
    return {
      error: `สร้างบัญชีสำเร็จ แต่บันทึกข้อมูลร้านไม่สำเร็จ: ${settingsError.message}`,
    };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.password,
  });

  if (signInError) {
    return {
      error: `สร้างบัญชีสำเร็จแล้ว แต่เข้าสู่ระบบอัตโนมัติไม่สำเร็จ: ${signInError.message}`,
    };
  }

  redirect("/pos");
}
