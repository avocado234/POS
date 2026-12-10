"use client";

import { useState, useTransition } from "react";
import { ArrowDownToLine } from "lucide-react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { recordStockInAction } from "@/app/(app)/inventory/actions";
import { formatBaht } from "@/lib/format";
import { getActiveVariants, getEffectiveVariantCost } from "@/lib/variants";
import type { PaymentMethod, Product, UserRole } from "@/types/database";

interface StockInModalProps {
  product: Product;
  role: UserRole;
  onClose: () => void;
}

export function StockInModal({ product, role, onClose }: StockInModalProps) {
  const activeVariants = getActiveVariants(product);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    activeVariants[0]?.id ?? null
  );
  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) ?? null;
  const currentStock = selectedVariant
    ? selectedVariant.stock_qty
    : product.stock_qty;
  const unitCost = getEffectiveVariantCost(product, selectedVariant);
  const [qtyStr, setQtyStr] = useState("10");
  const [recordExpense, setRecordExpense] = useState(role === "owner");
  const [totalCostStr, setTotalCostStr] = useState(() =>
    unitCost > 0 ? String(10 * unitCost) : ""
  );
  const [costManuallyEdited, setCostManuallyEdited] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const qty = Math.max(Math.trunc(Number(qtyStr) || 0), 0);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (qty <= 0) {
      setError("กรุณาระบุจำนวนรับเข้ามากกว่า 0");
      return;
    }

    const totalCost = Number(totalCostStr) || 0;
    if (role === "owner" && recordExpense && totalCost <= 0) {
      setError("กรุณากรอกยอดเงินที่จ่ายค่าซื้อสินค้า หรือปิดตัวเลือกบันทึกรายจ่าย");
      return;
    }

    startTransition(async () => {
      const res = await recordStockInAction({
        productId: product.id,
        variantId: selectedVariantId,
        qty,
        totalCost: role === "owner" && recordExpense ? totalCost : 0,
        recordExpense: role === "owner" && recordExpense,
        paymentMethod,
        note: note.trim() || undefined,
      });

      if (!res.ok) {
        setError(res.error ?? "บันทึกรับของเข้าไม่สำเร็จ");
        return;
      }
      onClose();
    });
  }

  return (
    <ModalSheet
      title="รับของเข้าสต็อก"
      subtitle={`${product.name}${selectedVariant ? ` (${selectedVariant.label})` : ""} (คงเหลือปัจจุบัน ${currentStock} ตัว)`}
      maxWidth="md"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
          {activeVariants.length > 0 ? (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-muted-foreground)]">
                เลือกไซส์ / สีที่รับเข้า
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeVariants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      if (!costManuallyEdited) {
                        const nextCost = getEffectiveVariantCost(product, v);
                        setTotalCostStr(
                          nextCost > 0 && qty > 0
                            ? String(Number((qty * nextCost).toFixed(2)))
                            : ""
                        );
                      }
                    }}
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

          <div>
            <label htmlFor="stock-in-qty" className="mb-1 block text-sm font-medium">
              จำนวนที่รับเข้าเพิ่ม (ตัว)
            </label>
            <input
              id="stock-in-qty"
              type="number"
              min={1}
              step="1"
              inputMode="numeric"
              required
              value={qtyStr}
              onChange={(e) => {
                const nextVal = e.target.value;
                setQtyStr(nextVal);
                if (!costManuallyEdited && unitCost > 0) {
                  const nextQty = Math.max(Math.trunc(Number(nextVal) || 0), 0);
                  setTotalCostStr(
                    nextQty > 0 ? String(Number((nextQty * unitCost).toFixed(2))) : ""
                  );
                }
              }}
              className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-lg font-semibold focus:border-[var(--color-primary)] focus:outline-none"
            />
            <p className="tabular-nums mt-1 text-xs text-[var(--color-muted-foreground)]">
              ยอดหลังรับเข้า: {currentStock + qty} ตัว
            </p>
          </div>

          {role === "owner" ? (
            <div className="space-y-3 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3.5">
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span className="text-sm font-medium text-[var(--color-foreground)]">
                  บันทึกลงรายจ่ายร้านค้าอัตโนมัติ
                </span>
                <input
                  type="checkbox"
                  checked={recordExpense}
                  onChange={(e) => setRecordExpense(e.target.checked)}
                  className="h-5 w-5 accent-[var(--color-primary)]"
                />
              </label>

              {recordExpense ? (
                <>
                  <div>
                    <label
                      htmlFor="stock-in-cost"
                      className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                    >
                      ยอดเงินที่จ่ายค่าซื้อของ (บาท)
                    </label>
                    <input
                      id="stock-in-cost"
                      type="number"
                      min={1}
                      step="1"
                      inputMode="decimal"
                      value={totalCostStr}
                      onChange={(e) => {
                        setCostManuallyEdited(true);
                        setTotalCostStr(e.target.value);
                      }}
                      placeholder="เช่น 1500"
                      className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-base font-semibold focus:border-[var(--color-primary)] focus:outline-none"
                    />
                    {unitCost > 0 ? (
                      <p className="tabular-nums mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                        คำนวณจากต้นทุน {formatBaht(unitCost)} × {qty} ตัว ={" "}
                        {formatBaht(qty * unitCost, true)} (แก้ไขยอดจริงได้)
                      </p>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("cash")}
                      className={`min-h-10 cursor-pointer rounded-lg border text-xs font-medium ${
                        paymentMethod === "cash"
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                          : "border-[var(--color-border)] bg-white"
                      }`}
                    >
                      จ่ายเงินสด
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("transfer")}
                      className={`min-h-10 cursor-pointer rounded-lg border text-xs font-medium ${
                        paymentMethod === "transfer"
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                          : "border-[var(--color-border)] bg-white"
                      }`}
                    >
                      โอนจ่าย
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}

          <div>
            <label htmlFor="stock-in-note" className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
              หมายเหตุ (ไม่บังคับ)
            </label>
            <input
              id="stock-in-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น รับจากประตูน้ำ รอบเช้า"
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
            className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <ArrowDownToLine className="h-4 w-4" />
            <span>{isPending ? "กำลังบันทึก..." : "ยืนยันรับของเข้า"}</span>
          </button>
        </form>
    </ModalSheet>
  );
}
