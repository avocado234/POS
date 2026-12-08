"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { createTransactionAction } from "@/app/(app)/cashflow/actions";
import { getBangkokDateStr } from "@/lib/format";
import type { PaymentMethod, TransactionType } from "@/types/database";

const EXPENSE_CATEGORIES = [
  "ซื้อสินค้าเข้าร้าน",
  "ค่าเช่าที่",
  "ค่าน้ำ / ค่าไฟ",
  "ค่าถุง / แพ็คของ",
  "ค่าแรงพนักงาน",
  "ค่าขนส่ง",
  "รายจ่ายอื่นๆ",
];

const INCOME_CATEGORIES = [
  "รายรับอื่นๆ",
  "ขายออนไลน์ / โอนนอกระบบ",
  "เงินลงทุนเพิ่ม",
];

interface TransactionFormModalProps {
  onClose: () => void;
}

export function TransactionFormModal({ onClose }: TransactionFormModalProps) {
  const [type, setType] = useState<TransactionType>("expense");
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amountStr, setAmountStr] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [dateStr, setDateStr] = useState(() => getBangkokDateStr());
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const categories =
    type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  function handleTypeChange(nextType: TransactionType) {
    setType(nextType);
    setCategory(
      nextType === "expense" ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amount = Number(amountStr) || 0;
    if (amount <= 0) {
      setError("กรุณากรอกจำนวนเงินมากกว่า 0");
      return;
    }

    startTransition(async () => {
      const res = await createTransactionAction({
        type,
        category,
        amount,
        paymentMethod,
        occurredAt: dateStr,
        note: note.trim() || undefined,
      });

      if (!res.ok) {
        setError(res.error ?? "บันทึกรายการไม่สำเร็จ");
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
      aria-label="บันทึกรายรับ-รายจ่าย"
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-2xl bg-[var(--color-card)] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3.5">
          <h2 className="text-base font-semibold">บันทึกรายรับ / รายจ่าย</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--color-muted-foreground)] hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleTypeChange("expense")}
              className={`min-h-11 cursor-pointer rounded-xl border text-sm font-semibold ${
                type === "expense"
                  ? "border-[var(--color-destructive)] bg-[var(--color-destructive)] text-white"
                  : "border-[var(--color-border)] bg-white"
              }`}
            >
              รายจ่าย
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange("income")}
              className={`min-h-11 cursor-pointer rounded-xl border text-sm font-semibold ${
                type === "income"
                  ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-white"
                  : "border-[var(--color-border)] bg-white"
              }`}
            >
              รายรับ
            </button>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--color-muted-foreground)]">
              หมวดหมู่
            </span>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    category === cat
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                      : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-slate-50"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="tx-amount" className="mb-1 block text-sm font-medium">
              จำนวนเงิน (บาท)
            </label>
            <input
              id="tx-amount"
              type="number"
              min={1}
              step="0.01"
              inputMode="decimal"
              required
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="0.00"
              className="tabular-nums min-h-12 w-full rounded-lg border border-[var(--color-border)] px-3 text-xl font-bold focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-date" className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                วันที่
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="min-h-10 w-full rounded-lg border border-[var(--color-border)] px-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                ช่องทาง
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("cash")}
                  className={`min-h-10 cursor-pointer rounded-lg border text-xs font-medium ${
                    paymentMethod === "cash"
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                      : "border-[var(--color-border)] bg-white"
                  }`}
                >
                  เงินสด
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
                  โอน
                </button>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="tx-note" className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
              รายละเอียดเพิ่มเติม (ไม่บังคับ)
            </label>
            <input
              id="tx-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น ค่าเช่าล็อคเดือนนี้"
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
            className="min-h-12 w-full cursor-pointer rounded-xl bg-[var(--color-primary)] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {isPending ? "กำลังบันทึก..." : "บันทึกรายการ"}
          </button>
        </form>
      </div>
    </div>
  );
}
