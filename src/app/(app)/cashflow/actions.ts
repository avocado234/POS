"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const RECEIPT_PATH_REGEX = /^receipts\/[a-zA-Z0-9._-]+$/;

const createTxSchema = z.object({
  type: z.enum(["income", "expense"]),
  category: z.string().trim().min(1, "กรุณาเลือกหมวดหมู่").max(60),
  amount: z.number().positive("จำนวนเงินต้องมากกว่า 0"),
  paymentMethod: z.enum(["cash", "transfer"]),
  occurredAt: z.string().min(1),
  note: z.string().max(200).optional(),
  receiptPath: z.string().regex(RECEIPT_PATH_REGEX).nullable().optional(),
});

export async function createTransactionAction(
  input: z.infer<typeof createTxSchema>
): Promise<{ ok: boolean; error?: string }> {
  const profile = await requireRole("owner");

  const parsed = createTxSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("transactions").insert({
    type: parsed.data.type,
    category: parsed.data.category,
    amount: parsed.data.amount,
    payment_method: parsed.data.paymentMethod,
    occurred_at: `${parsed.data.occurredAt}T12:00:00+07:00`,
    note: parsed.data.note?.trim() || null,
    receipt_path:
      parsed.data.type === "expense" ? (parsed.data.receiptPath ?? null) : null,
    is_auto: false,
    created_by: profile.id,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/cashflow");
  revalidatePath("/reports");
  return { ok: true };
}

export async function deleteTransactionAction(
  transactionId: string
): Promise<{ ok: boolean; error?: string }> {
  await requireRole("owner");

  if (!z.string().uuid().safeParse(transactionId).success) {
    return { ok: false, error: "รหัสรายการไม่ถูกต้อง" };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("transactions")
    .select("receipt_path")
    .eq("id", transactionId)
    .eq("is_auto", false)
    .maybeSingle();

  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", transactionId)
    .eq("is_auto", false);

  if (error) {
    return { ok: false, error: error.message };
  }

  if (existing?.receipt_path && RECEIPT_PATH_REGEX.test(existing.receipt_path)) {
    await supabase.storage
      .from("expense-receipts")
      .remove([existing.receipt_path]);
  }

  revalidatePath("/cashflow");
  revalidatePath("/reports");
  return { ok: true };
}

export async function getReceiptSignedUrlAction(
  receiptPath: string
): Promise<{ ok: boolean; url?: string; error?: string }> {
  await requireRole("owner");

  if (!RECEIPT_PATH_REGEX.test(receiptPath)) {
    return { ok: false, error: "ที่อยู่ไฟล์ไม่ถูกต้อง" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from("expense-receipts")
    .createSignedUrl(receiptPath, 300);

  if (error || !data?.signedUrl) {
    return { ok: false, error: error?.message ?? "เปิดรูปบิลไม่สำเร็จ" };
  }

  return { ok: true, url: data.signedUrl };
}
