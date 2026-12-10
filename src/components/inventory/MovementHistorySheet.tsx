"use client";

import { ModalSheet } from "@/components/ui/ModalSheet";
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
    <ModalSheet
      title={`ประวัติสต็อก: ${product.name}`}
      subtitle={`คงเหลือปัจจุบัน ${product.stock_qty} ตัว`}
      onClose={onClose}
    >
      <div className="space-y-2">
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
                      {m.variant_label ? (
                        <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {m.variant_label}
                        </span>
                      ) : null}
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
    </ModalSheet>
  );
}
