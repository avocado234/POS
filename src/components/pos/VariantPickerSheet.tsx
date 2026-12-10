"use client";

import { Minus, Plus } from "lucide-react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { formatBaht } from "@/lib/format";
import {
  getActiveVariants,
  getCartItemKey,
  getEffectiveVariantPrice,
} from "@/lib/variants";
import type { CartItem, Product, ProductVariant } from "@/types/database";

interface VariantPickerSheetProps {
  product: Product;
  cartMap: Map<string, CartItem>;
  onAddVariant: (product: Product, variant: ProductVariant) => void;
  onUpdateQty: (key: string, qty: number) => void;
  onClose: () => void;
}

export function VariantPickerSheet({
  product,
  cartMap,
  onAddVariant,
  onUpdateQty,
  onClose,
}: VariantPickerSheetProps) {
  const variants = getActiveVariants(product);

  return (
    <ModalSheet
      title={product.name}
      subtitle="เลือกไซส์ / สี ที่ต้องการเพิ่มลงบิล"
      maxWidth="md"
      onClose={onClose}
    >
      <div className="space-y-2">
        {variants.map((variant) => {
          const itemKey = getCartItemKey(product.id, variant.id);
          const inCart = cartMap.get(itemKey);
          const outOfStock = variant.stock_qty <= 0;
          const lowStock =
            !outOfStock && variant.stock_qty <= variant.low_stock_threshold;
          const price = getEffectiveVariantPrice(product, variant);

          return (
            <div
              key={variant.id}
              className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                inCart
                  ? "border-[var(--color-primary)] bg-slate-50"
                  : "border-[var(--color-border)] bg-white"
              } ${outOfStock ? "opacity-55" : ""}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--color-foreground)]">
                    {variant.label}
                  </span>
                  <span
                    className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                      outOfStock
                        ? "bg-red-50 text-[var(--color-destructive)]"
                        : lowStock
                          ? "bg-amber-50 text-amber-800"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {outOfStock ? "หมด" : `เหลือ ${variant.stock_qty}`}
                  </span>
                </div>
                <p className="tabular-nums mt-0.5 text-xs font-bold text-[var(--color-primary)]">
                  {formatBaht(price)}
                </p>
              </div>

              {inCart ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(itemKey, inCart.qty - 1)}
                    aria-label={`ลดจำนวน ${variant.label}`}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--color-border)] bg-white hover:bg-slate-100 active:scale-95"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="tabular-nums w-6 text-center text-sm font-bold">
                    {inCart.qty}
                  </span>
                  <button
                    type="button"
                    disabled={inCart.qty >= variant.stock_qty}
                    onClick={() => onAddVariant(product, variant)}
                    aria-label={`เพิ่มจำนวน ${variant.label}`}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--color-border)] bg-white hover:bg-slate-100 active:scale-95 disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onAddVariant(product, variant)}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-[var(--color-primary)] px-3 text-xs font-semibold text-white transition-transform duration-150 hover:bg-slate-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>เพิ่ม</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ModalSheet>
  );
}
