"use client";

import { X } from "lucide-react";
import { formatDateTimeTH } from "@/lib/format";
import type { MovementType, Product, StockMovement } from "@/types/database";

const MOVEMENT_LABEL: Record<MovementType, string> = {
  stock_in: "รับของเข้า",
  sale: "ขายหน้าร้าน",
  audit_adjust: "เช็คสต็อก",
  void_return: "คืนจากยกเลิกบิล",
};

interface MovementHistorySheetProps {
  product: Product;
  movements: StockMovement[];
  onClose: () => void;
}

export function MovementHistorySheet({
  product,
  movements,
  onClose,
}: MovementHistorySheetProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ประวัติความเคลื่อนไหวสต็อก"
    >
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-2xl bg-[var(--color-card)] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3.5">
          <div>
            <h2 className="text-base font-semibold">ประวัติสต็อก: {product.name}</h2>
            <p className="tabular-nums text-xs text-[var(--color-muted-foreground)]">
              คงเหลือปัจจุบัน {product.stock_qty} ตัว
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

        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {movements.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--color-muted-foreground)]">
              ยังไม่มีประวัติความเคลื่อนไหว
            </p>
          ) : (
            movements.map((m) => {
              const positive = m.qty_change > 0;
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-white p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {MOVEMENT_LABEL[m.type]}
                      </span>
                      <span className="text-[11px] text-[var(--color-muted-foreground)]">
                        {formatDateTimeTH(m.created_at)}
                      </span>
                    </div>
                    {m.note ? (
                      <p className="mt-1 truncate text-xs text-[var(--color-muted-foreground)]">
                        {m.note}
                      </p>
                    ) : null}
                  </div>
                  <div className="shrink-0 pl-3 text-right">
                    <p
                      className={`tabular-nums text-sm font-bold ${
                        positive
                          ? "text-emerald-700"
                          : m.qty_change < 0
                            ? "text-[var(--color-destructive)]"
                            : "text-slate-600"
                      }`}
                    >
                      {positive ? `+${m.qty_change}` : m.qty_change}
                    </p>
                    <p className="tabular-nums text-[11px] text-[var(--color-muted-foreground)]">
                      {m.qty_before} → {m.qty_after}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
