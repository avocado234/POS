"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { formatBaht, formatTimeTH } from "@/lib/format";
import type { HeldBill } from "@/types/database";

interface HeldBillsSheetProps {
  bills: HeldBill[];
  onRestore: (bill: HeldBill) => void;
  onDelete: (billId: string) => void;
  onClose: () => void;
}

export function HeldBillsSheet({
  bills,
  onRestore,
  onDelete,
  onClose,
}: HeldBillsSheetProps) {
  return (
    <ModalSheet title={`บิลที่พักไว้ (${bills.length})`} onClose={onClose}>
      <div className="space-y-2.5">
        {bills.length === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--color-muted-foreground)]">
            ยังไม่มีบิลที่พักไว้
          </p>
        ) : (
          bills.map((bill, index) => {
            const totalQty = bill.items.reduce((sum, i) => sum + i.qty, 0);
            const totalAmt = bill.items.reduce(
              (sum, i) => sum + i.qty * i.unitPrice,
              0
            );
            const netAmt = Math.max(totalAmt - (bill.discount || 0), 0);

            return (
              <div
                key={bill.id}
                className="rounded-xl border border-[var(--color-border)] bg-white p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--color-foreground)]">
                        {bill.label || `บิลพัก #${bills.length - index}`}
                      </span>
                      <span className="text-xs text-[var(--color-muted-foreground)]">
                        {formatTimeTH(bill.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                      {bill.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="tabular-nums text-sm font-bold text-[var(--color-foreground)]">
                      {formatBaht(netAmt, true)}
                    </p>
                    <p className="tabular-nums text-[11px] text-[var(--color-muted-foreground)]">
                      {totalQty} ตัว
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-end gap-2 border-t border-[var(--color-border)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => onDelete(bill.id)}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[var(--color-destructive)] hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>ลบ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestore(bill)}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>เรียกคืนมาคิดเงิน</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </ModalSheet>
  );
}
