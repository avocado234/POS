"use client";

import { useState, useTransition } from "react";
import { Ban } from "lucide-react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { voidSaleAction } from "@/app/(app)/pos/actions";
import { formatBaht, formatTimeTH } from "@/lib/format";
import { formatProductWithVariant } from "@/lib/variants";
import type { Sale, UserRole } from "@/types/database";

interface RecentSalesSheetProps {
  sales: Sale[];
  role: UserRole;
  onClose: () => void;
}

export function RecentSalesSheet({
  sales,
  role,
  onClose,
}: RecentSalesSheetProps) {
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleVoid(saleId: string) {
    setError(null);
    setVoidingId(saleId);
    startTransition(async () => {
      const res = await voidSaleAction(saleId, "ยกเลิกบิลจากหน้าขาย");
      setVoidingId(null);
      if (!res.ok) {
        setError(res.error ?? "ยกเลิกบิลไม่สำเร็จ");
      }
    });
  }

  return (
    <ModalSheet title={`บิลขายวันนี้ (${sales.length})`} onClose={onClose}>
      <div className="space-y-2.5">
          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[var(--color-destructive)]">
              {error}
            </div>
          ) : null}

          {sales.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--color-muted-foreground)]">
              วันนี้ยังไม่มีรายการขาย
            </p>
          ) : (
            sales.map((sale) => {
              const isVoided = sale.status === "voided";
              return (
                <div
                  key={sale.id}
                  className={`rounded-xl border p-3.5 ${
                    isVoided
                      ? "border-red-200 bg-red-50/40 opacity-75"
                      : "border-[var(--color-border)] bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[var(--color-foreground)]">
                          {sale.receipt_no}
                        </span>
                        <span className="text-xs text-[var(--color-muted-foreground)]">
                          {formatTimeTH(sale.created_at)}
                        </span>
                        {isVoided ? (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                            ยกเลิกแล้ว
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        {(sale.sale_items ?? [])
                          .map(
                            (i) =>
                              `${formatProductWithVariant(i.product_name, i.variant_label)} ×${i.qty}`
                          )
                          .join(", ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="tabular-nums text-sm font-bold text-[var(--color-foreground)]">
                        {formatBaht(Number(sale.total), true)}
                      </p>
                      <p className="text-[11px] text-[var(--color-muted-foreground)]">
                        {sale.payment_method === "cash"
                          ? "เงินสด"
                          : sale.payment_method === "split"
                            ? `จ่ายผสม (สด ${formatBaht(Number(sale.cash_amount ?? 0))} / โอน ${formatBaht(Number(sale.transfer_amount ?? 0))})`
                            : "โอน/พร้อมเพย์"}
                      </p>
                    </div>
                  </div>

                  {role === "owner" && !isVoided ? (
                    <div className="mt-2.5 flex justify-end border-t border-[var(--color-border)] pt-2">
                      <button
                        type="button"
                        disabled={isPending && voidingId === sale.id}
                        onClick={() => handleVoid(sale.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--color-destructive)] hover:bg-red-50 disabled:opacity-50"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>
                          {isPending && voidingId === sale.id
                            ? "กำลังยกเลิก..."
                            : "ยกเลิกบิล (คืนสต็อก)"}
                        </span>
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
      </div>
    </ModalSheet>
  );
}
