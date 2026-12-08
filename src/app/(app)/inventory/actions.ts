"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const productSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "กรุณากรอกชื่อสินค้า").max(100),
  defaultPrice: z.number().min(0, "ราคาต้องไม่ติดลบ"),
  costPrice: z.number().min(0, "ต้นทุนต้องไม่ติดลบ").optional(),
  initialStock: z.number().int().min(0).optional(),
  recordInitialExpense: z.boolean().optional(),
  paymentMethod: z.enum(["cash", "transfer"]).optional(),
  lowStockThreshold: z.number().int().min(0),
  colorTag: z.string().trim().min(4).max(20),
  imageUrl: z.string().url().nullable().optional(),
});

export async function upsertProductAction(
  input: z.infer<typeof productSchema>
): Promise<{ ok: boolean; error?: string }> {
  const profile = await requireRole("any");

  const parsed = productSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลสินค้าไม่ถูกต้อง",
    };
  }

  const supabase = await createClient();
  const {
    id,
    name,
    defaultPrice,
    costPrice,
    initialStock,
    recordInitialExpense = true,
    paymentMethod = "cash",
    lowStockThreshold,
    colorTag,
    imageUrl,
  } = parsed.data;

  const isOwner = profile.role === "owner";

  if (id) {
    const updatePayload: Record<string, unknown> = {
      name,
      default_price: defaultPrice,
      low_stock_threshold: lowStockThreshold,
      color_tag: colorTag,
      image_url: imageUrl ?? null,
      updated_at: new Date().toISOString(),
    };
    if (isOwner && typeof costPrice === "number") {
      updatePayload.cost_price = costPrice;
    }

    const { error } = await supabase
      .from("products")
      .update(updatePayload)
      .eq("id", id);

    if (error) {
      return { ok: false, error: error.message };
    }
  } else {
    const startQty = initialStock ?? 0;
    const { data: created, error } = await supabase
      .from("products")
      .insert({
        name,
        default_price: defaultPrice,
        cost_price: isOwner && typeof costPrice === "number" ? costPrice : 0,
        stock_qty: 0,
        low_stock_threshold: lowStockThreshold,
        color_tag: colorTag,
        image_url: imageUrl ?? null,
      })
      .select("id")
      .single();

    if (error || !created) {
      return { ok: false, error: error?.message ?? "เพิ่มสินค้าไม่สำเร็จ" };
    }

    if (startQty > 0) {
      const unitCost = isOwner && typeof costPrice === "number" ? costPrice : 0;
      const initialTotalCost =
        isOwner && recordInitialExpense && unitCost > 0
          ? Number((startQty * unitCost).toFixed(2))
          : 0;

      await supabase.rpc("record_stock_in", {
        p_product_id: created.id,
        p_qty: startQty,
        p_total_cost: initialTotalCost,
        p_record_expense: initialTotalCost > 0,
        p_payment_method: paymentMethod,
        p_note: `สต็อกตั้งต้น (${profile.display_name})`,
      });

      if (initialTotalCost > 0) {
        revalidatePath("/cashflow");
        revalidatePath("/reports");
      }
    }
  }

  revalidatePath("/inventory");
  revalidatePath("/pos");
  return { ok: true };
}

export async function deleteProductAction(
  productId: string
): Promise<{ ok: boolean; error?: string }> {
  await requireRole("owner");

  if (!z.string().uuid().safeParse(productId).success) {
    return { ok: false, error: "รหัสสินค้าไม่ถูกต้อง" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", productId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/inventory");
  revalidatePath("/pos");
  return { ok: true };
}

const stockInSchema = z.object({
  productId: z.string().uuid(),
  qty: z.number().int().positive("จำนวนรับเข้าต้องมากกว่า 0"),
  totalCost: z.number().min(0).default(0),
  recordExpense: z.boolean().default(false),
  paymentMethod: z.enum(["cash", "transfer"]).default("cash"),
  note: z.string().max(200).optional(),
});

export async function recordStockInAction(
  input: z.infer<typeof stockInSchema>
): Promise<{ ok: boolean; error?: string }> {
  const profile = await requireRole("any");

  const parsed = stockInSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลรับเข้าไม่ถูกต้อง",
    };
  }

  const allowExpense = profile.role === "owner" && parsed.data.recordExpense;
  const supabase = await createClient();

  const { error } = await supabase.rpc("record_stock_in", {
    p_product_id: parsed.data.productId,
    p_qty: parsed.data.qty,
    p_total_cost: allowExpense ? parsed.data.totalCost : 0,
    p_record_expense: allowExpense,
    p_payment_method: parsed.data.paymentMethod,
    p_note: parsed.data.note?.trim() || null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/inventory");
  revalidatePath("/pos");
  revalidatePath("/cashflow");
  revalidatePath("/reports");
  return { ok: true };
}

const stockAuditSchema = z.object({
  productId: z.string().uuid(),
  actualQty: z.number().int().min(0, "จำนวนต้องไม่ติดลบ"),
  note: z.string().max(200).optional(),
});

export async function recordStockAuditAction(
  input: z.infer<typeof stockAuditSchema>
): Promise<{ ok: boolean; error?: string }> {
  await requireRole("any");

  const parsed = stockAuditSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลตรวจนับไม่ถูกต้อง",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_stock_audit", {
    p_product_id: parsed.data.productId,
    p_actual_qty: parsed.data.actualQty,
    p_note: parsed.data.note?.trim() || null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/inventory");
  revalidatePath("/pos");
  return { ok: true };
}
