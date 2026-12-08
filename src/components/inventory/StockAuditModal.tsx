"use client";

import { useState, useTransition } from "react";
import { X, ClipboardCheck } from "lucide-react";
import { recordStockAuditAction } from "@/app/(app)/inventory/actions";
import type { Product } from "@/types/database";

interface StockAuditModalProps {
  product: Product;
  onClose: () => void;
}

export function StockAuditModal({ product, onClose }: StockAuditModalProps) {
  const [actualStr, setActualStr] = useState(String(product.stock_qty));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const actualQty = Math.max(Math.trunc(Number(actualStr) || 0), 0);
  const diff = actualQty - product.stock_qty;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await recordStockAuditAction({
        productId: product.id,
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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="เช็คสต็อกจริง"
    >
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-2xl bg-[var(--color-card)] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3.5">
          <div>
            <h2 className="text-base font-semibold">เช็คสต็อกจริง</h2>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {product.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--color-muted-foreground)] hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4">
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3 text-center">
            <div>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                ยอดในระบบ
              </p>
              <p className="tabular-nums mt-0.5 text-xl font-bold text-[var(--color-foreground)]">
                {product.stock_qty}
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
      </div>
    </div>
  );
}
