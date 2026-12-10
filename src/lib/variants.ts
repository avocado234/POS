import type { Product, ProductVariant } from "@/types/database";

export function getCartItemKey(
  productId: string,
  variantId?: string | null
): string {
  return variantId ? `${productId}:${variantId}` : productId;
}

export function getActiveVariants(product: Product): ProductVariant[] {
  const list = product.product_variants ?? [];
  return list
    .filter((v) => v.is_active)
    .slice()
    .sort(
      (a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label)
    );
}

export function getEffectiveVariantPrice(
  product: Product,
  variant?: ProductVariant | null
): number {
  if (variant && variant.price_override !== null && variant.price_override !== undefined) {
    return Number(variant.price_override);
  }
  return Number(product.default_price);
}

export function getEffectiveVariantCost(
  product: Product,
  variant?: ProductVariant | null
): number {
  if (variant && variant.cost_override !== null && variant.cost_override !== undefined) {
    return Number(variant.cost_override);
  }
  return Number(product.cost_price ?? 0);
}

export function formatProductWithVariant(
  name: string,
  variantLabel?: string | null
): string {
  return variantLabel ? `${name} (${variantLabel})` : name;
}

export interface VariantDraftInput {
  id?: string;
  label: string;
  stockQty?: number;
  priceOverride?: number | null;
  costOverride?: number | null;
  lowStockThreshold?: number;
}

export function normalizeVariantInputs<T extends VariantDraftInput>(
  rows: T[]
): { ok: true; items: T[] } | { ok: false; error: string } {
  const seen = new Set<string>();
  const normalized: T[] = [];

  for (const row of rows) {
    const label = row.label.trim();
    if (!label) {
      return { ok: false, error: "กรุณาระบุชื่อไซส์/สีให้ครบทุกแถว" };
    }
    const key = label.toLowerCase();
    if (seen.has(key)) {
      return { ok: false, error: `ชื่อตัวเลือก "${label}" ซ้ำกัน` };
    }
    seen.add(key);
    normalized.push({ ...row, label });
  }

  return { ok: true, items: normalized };
}
