"use client";

import { useState, useTransition } from "react";
import { ClipboardCheck } from "lucide-react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { recordStockAuditAction } from "@/app/(app)/inventory/actions";
import { getActiveVariants } from "@/lib/variants";
import type { Product } from "@/types/database";

interface StockAuditModalProps {
  product: Product;
  onClose: () => void;
}

export function StockAuditModal({ product, onClose }: StockAuditModalProps) {
  const activeVariants = getActiveVariants(product);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    activeVariants[0]?.id ?? null
  );
  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) ?? null;
  const systemStock = selectedVariant
    ? selectedVariant.stock_qty
    : product.stock_qty;

  const [actualStr, setActualStr] = useState(String(systemStock));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const actualQty = Math.max(Math.trunc(Number(actualStr) || 0), 0);
  const diff = actualQty - systemStock;

  function handleSelectVariant(variantId: string, stockQty: number) {
    setSelectedVariantId(variantId);
    setActualStr(String(stockQty));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await recordStockAuditAction({
        productId: product.id,
        variantId: selectedVariantId,
        actualQty,
        note: note.trim() || undefined,
      });

      if (!res.ok) {
        setError(res.error ?? "บันทึกผลตรวจนับไม่สำเร็จ");
        return;
      }
      onClose();
    });
  }

  return (
    <ModalSheet
      title="เช็คสต็อกจริง"
      subtitle={`${product.name}${selectedVariant ? ` (${selectedVariant.label})` : ""}`}
      maxWidth="md"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
          {activeVariants.length > 0 ? (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-muted-foreground)]">
                เลือกไซส์ / สีที่ตรวจนับ
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeVariants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleSelectVariant(v.id, v.stock_qty)}
                    className={`tabular-nums min-h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-all duration-150 active:scale-95 ${
                      selectedVariantId === v.id
                        ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                        : "border-[var(--color-border)] bg-white hover:bg-slate-50"
                    }`}
                  >
                    {v.label} ({v.stock_qty})
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3 text-center">
            <div>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                ยอดในระบบ
              </p>
              <p className="tabular-nums mt-0.5 text-xl font-bold text-[var(--color-foreground)]">
                {systemStock}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                ผลต่าง
              </p>
              <p
                className={`tabular-nums mt-0.5 text-xl font-bold ${
                  diff === 0
                    ? "text-emerald-700"
                    : diff > 0
                      ? "text-sky-700"
                      : "text-[var(--color-destructive)]"
                }`}
              >
                {diff > 0 ? `+${diff}` : diff === 0 ? "ตรงกัน" : diff}
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="audit-qty" className="mb-1 block text-sm font-medium">
              จำนวนที่นับได้จริงหน้าร้าน (ตัว)
            </label>
            <input
              id="audit-qty"
              type="number"
              min={0}
              step="1"
              inputMode="numeric"
              required
              value={actualStr}
              onChange={(e) => setActualStr(e.target.value)}
              className="tabular-nums min-h-12 w-full rounded-lg border border-[var(--color-border)] px-3 text-xl font-bold focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="audit-note" className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
              หมายเหตุการปรับยอด (ไม่บังคับ)
            </label>
            <input
              id="audit-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น นับประจำวัน / ชำรุด 1 ตัว"
              className="min-h-10 w-full rounded-lg border border-[var(--color-border)] px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-[var(--color-destructive)]">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={isPending}
            className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>{isPending ? "กำลังปรับยอด..." : "บันทึกผลเช็คสต็อก"}</span>
          </button>
        </form>
    </ModalSheet>
  );
}
