"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const saleItemSchema = z.object({
  product_id: z.string().uuid(),
  variant_id: z.string().uuid().nullable().optional(),
  qty: z.number().int().positive(),
  unit_price: z.number().min(0),
});

const createSaleSchema = z.object({
  items: z.array(saleItemSchema).min(1, "กรุณาเลือกสินค้าอย่างน้อย 1 รายการ"),
  discount: z.number().min(0),
  payment_method: z.enum(["cash", "transfer", "split"]),
  cash_received: z.number().min(0).nullable(),
  transfer_amount: z.number().min(0).nullable().optional(),
  note: z.string().max(200).optional(),
});

export interface CreateSaleResult {
  ok: boolean;
  error?: string;
  receiptNo?: string;
  total?: number;
  changeAmount?: number;
}

export async function createSaleAction(
  input: z.infer<typeof createSaleSchema>
): Promise<CreateSaleResult> {
  await requireRole("any");

  const parsed = createSaleSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลบิลไม่ถูกต้อง",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_pos_sale", {
    p_items: parsed.data.items,
    p_discount: parsed.data.discount,
    p_payment_method: parsed.data.payment_method,
    p_cash_received:
      parsed.data.payment_method === "transfer"
        ? null
        : parsed.data.cash_received,
    p_note: parsed.data.note ?? null,
    p_transfer_amount:
      parsed.data.payment_method === "split"
        ? (parsed.data.transfer_amount ?? null)
        : null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/pos");
  revalidatePath("/inventory");
  revalidatePath("/cashflow");
  revalidatePath("/reports");
  revalidatePath("/reports/audit");

  const result = data as {
    receipt_no: string;
    total: number;
    change_amount: number;
  };

  return {
    ok: true,
    receiptNo: result.receipt_no,
    total: Number(result.total),
    changeAmount: Number(result.change_amount ?? 0),
  };
}

export async function voidSaleAction(
  saleId: string,
  reason?: string
): Promise<{ ok: boolean; error?: string }> {
  await requireRole("owner");

  const idSchema = z.string().uuid();
  if (!idSchema.safeParse(saleId).success) {
    return { ok: false, error: "รหัสบิลไม่ถูกต้อง" };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("void_pos_sale", {
    p_sale_id: saleId,
    p_reason: reason ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/pos");
  revalidatePath("/inventory");
  revalidatePath("/cashflow");
  revalidatePath("/reports");
  revalidatePath("/reports/audit");

  return { ok: true };
}
