"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const createTxSchema = z.object({
  type: z.enum(["income", "expense"]),
  category: z.string().trim().min(1, "กรุณาเลือกหมวดหมู่").max(60),
  amount: z.number().positive("จำนวนเงินต้องมากกว่า 0"),
  paymentMethod: z.enum(["cash", "transfer"]),
  occurredAt: z.string().min(1),
  note: z.string().max(200).optional(),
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
  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", transactionId)
    .eq("is_auto", false);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/cashflow");
  revalidatePath("/reports");
  return { ok: true };
}
