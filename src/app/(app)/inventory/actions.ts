"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { writeServerAuditLog } from "@/lib/audit-server";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { normalizeVariantInputs } from "@/lib/variants";

const variantDraftSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().min(1, "กรุณาระบุชื่อไซส์/สี").max(40),
  stockQty: z.number().int().min(0).optional(),
  priceOverride: z.number().min(0).nullable().optional(),
  costOverride: z.number().min(0).nullable().optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
});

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
  variants: z.array(variantDraftSchema).optional(),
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
    variants,
  } = parsed.data;

  const isOwner = profile.role === "owner";

  let normalizedVariants: z.infer<typeof variantDraftSchema>[] | undefined;
  if (variants && variants.length > 0) {
    const check = normalizeVariantInputs(variants);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    normalizedVariants = check.items;
  }

  let productId = id;

  if (id) {
    const { data: before } = await supabase
      .from("products")
      .select("name, default_price, cost_price")
      .eq("id", id)
      .maybeSingle();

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

    if (normalizedVariants) {
      const { data: existingVariants } = await supabase
        .from("product_variants")
        .select("id")
        .eq("product_id", id)
        .eq("is_active", true);

      const keepIds = new Set(
        normalizedVariants.map((v) => v.id).filter(Boolean) as string[]
      );
      const toDeactivate = (existingVariants ?? [])
        .map((v) => v.id as string)
        .filter((vid) => !keepIds.has(vid));

      if (toDeactivate.length > 0) {
        await supabase
          .from("product_variants")
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .in("id", toDeactivate);
      }

      for (let i = 0; i < normalizedVariants.length; i++) {
        const v = normalizedVariants[i];
        if (v.id) {
          const vPayload: Record<string, unknown> = {
            label: v.label,
            price_override: v.priceOverride ?? null,
            low_stock_threshold: v.lowStockThreshold ?? lowStockThreshold,
            sort_order: i,
            is_active: true,
            updated_at: new Date().toISOString(),
          };
          if (isOwner && v.costOverride !== undefined) {
            vPayload.cost_override = v.costOverride;
          }
          const { error: vErr } = await supabase
            .from("product_variants")
            .update(vPayload)
            .eq("id", v.id)
            .eq("product_id", id);
          if (vErr) return { ok: false, error: vErr.message };
        } else {
          const { data: insertedVariant, error: vInsErr } = await supabase
            .from("product_variants")
            .insert({
              product_id: id,
              label: v.label,
              stock_qty: 0,
              low_stock_threshold: v.lowStockThreshold ?? lowStockThreshold,
              price_override: v.priceOverride ?? null,
              cost_override: isOwner ? (v.costOverride ?? null) : null,
              sort_order: i,
              is_active: true,
            })
            .select("id")
            .single();

          if (vInsErr || !insertedVariant) {
            return { ok: false, error: vInsErr?.message ?? "เพิ่มตัวเลือกไม่สำเร็จ" };
          }

          if ((v.stockQty ?? 0) > 0) {
            await supabase.rpc("record_stock_in", {
              p_product_id: id,
              p_qty: v.stockQty!,
              p_total_cost: 0,
              p_record_expense: false,
              p_payment_method: paymentMethod,
              p_note: `เพิ่มตัวเลือก ${v.label} (${profile.display_name})`,
              p_variant_id: insertedVariant.id,
            });
          }
        }
      }

      const { data: syncedVariants } = await supabase
        .from("product_variants")
        .select("stock_qty")
        .eq("product_id", id)
        .eq("is_active", true);

      const totalVariantStock = (syncedVariants ?? []).reduce(
        (sum, row) => sum + Number(row.stock_qty ?? 0),
        0
      );
      await supabase
        .from("products")
        .update({ stock_qty: totalVariantStock, updated_at: new Date().toISOString() })
        .eq("id", id);
    } else if (variants && variants.length === 0) {
      await supabase
        .from("product_variants")
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq("product_id", id)
        .eq("is_active", true);
    }

    if (
      before &&
      (before.name !== name ||
        Number(before.default_price) !== defaultPrice ||
        (isOwner &&
          typeof costPrice === "number" &&
          Number(before.cost_price ?? 0) !== costPrice))
    ) {
      await writeServerAuditLog(
        supabase,
        profile,
        "product_update",
        `แก้ไขสินค้า ${name} (ราคา ฿${before.default_price} → ฿${defaultPrice})`,
        {
          product_id: id,
          before_price: before.default_price,
          after_price: defaultPrice,
        }
      );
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
    productId = created.id;

    if (normalizedVariants) {
      const unitCost = isOwner && typeof costPrice === "number" ? costPrice : 0;
      for (let i = 0; i < normalizedVariants.length; i++) {
        const v = normalizedVariants[i];
        const { data: createdVariant, error: vErr } = await supabase
          .from("product_variants")
          .insert({
            product_id: created.id,
            label: v.label,
            stock_qty: 0,
            low_stock_threshold: v.lowStockThreshold ?? lowStockThreshold,
            price_override: v.priceOverride ?? null,
            cost_override: isOwner ? (v.costOverride ?? null) : null,
            sort_order: i,
            is_active: true,
          })
          .select("id")
          .single();

        if (vErr || !createdVariant) {
          return { ok: false, error: vErr?.message ?? "เพิ่มตัวเลือกไม่สำเร็จ" };
        }

        const vQty = v.stockQty ?? 0;
        if (vQty > 0) {
          const vUnitCost =
            isOwner && v.costOverride !== null && v.costOverride !== undefined
              ? v.costOverride
              : unitCost;
          const vTotalCost =
            isOwner && recordInitialExpense && vUnitCost > 0
              ? Number((vQty * vUnitCost).toFixed(2))
              : 0;

          await supabase.rpc("record_stock_in", {
            p_product_id: created.id,
            p_qty: vQty,
            p_total_cost: vTotalCost,
            p_record_expense: vTotalCost > 0,
            p_payment_method: paymentMethod,
            p_note: `สต็อกตั้งต้น ${v.label} (${profile.display_name})`,
            p_variant_id: createdVariant.id,
          });
        }
      }
      if (isOwner && recordInitialExpense) {
        revalidatePath("/cashflow");
        revalidatePath("/reports");
      }
    } else if (startQty > 0) {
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
        p_variant_id: null,
      });

      if (initialTotalCost > 0) {
        revalidatePath("/cashflow");
        revalidatePath("/reports");
      }
    }
  }

  void productId;
  revalidatePath("/inventory");
  revalidatePath("/pos");
  revalidatePath("/reports/audit");
  return { ok: true };
}

export async function deleteProductAction(
  productId: string
): Promise<{ ok: boolean; error?: string }> {
  const profile = await requireRole("owner");

  if (!z.string().uuid().safeParse(productId).success) {
    return { ok: false, error: "รหัสสินค้าไม่ถูกต้อง" };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("products")
    .select("name")
    .eq("id", productId)
    .maybeSingle();

  const { error } = await supabase
    .from("products")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", productId);

  if (error) {
    return { ok: false, error: error.message };
  }

  await writeServerAuditLog(
    supabase,
    profile,
    "product_delete",
    `ปิดการใช้งานสินค้า ${existing?.name ?? productId}`,
    { product_id: productId }
  );

  revalidatePath("/inventory");
  revalidatePath("/pos");
  revalidatePath("/reports/audit");
  return { ok: true };
}

const stockInSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().nullable().optional(),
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
    p_variant_id: parsed.data.variantId ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/inventory");
  revalidatePath("/pos");
  revalidatePath("/cashflow");
  revalidatePath("/reports");
  revalidatePath("/reports/audit");
  return { ok: true };
}

const stockAuditSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().nullable().optional(),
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
    p_variant_id: parsed.data.variantId ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/inventory");
  revalidatePath("/pos");
  revalidatePath("/reports/audit");
  return { ok: true };
}
