"use client";

import { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { Upload, X } from "lucide-react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { createTransactionAction } from "@/app/(app)/cashflow/actions";
import { getBangkokDateStr } from "@/lib/format";
import { compressImageFile } from "@/lib/image-compress";
import { createClient } from "@/lib/supabase/client";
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
  const [receiptPath, setReceiptPath] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    return () => {
      if (receiptPreview) {
        URL.revokeObjectURL(receiptPreview);
      }
    };
  }, [receiptPreview]);

  async function handleReceiptUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError("รูปบิลต้องมีขนาดไม่เกิน 10MB");
      return;
    }

    setError(null);
    setUploadingReceipt(true);
    try {
      const compressed = await compressImageFile(file, 1200, 0.75);
      const filePath = `receipts/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("expense-receipts")
        .upload(filePath, compressed, { contentType: "image/jpeg" });

      if (uploadError) {
        setError(`อัปโหลดรูปบิลไม่สำเร็จ: ${uploadError.message}`);
        return;
      }

      if (receiptPreview) {
        URL.revokeObjectURL(receiptPreview);
      }
      setReceiptPath(filePath);
      setReceiptPreview(URL.createObjectURL(compressed));
    } catch {
      setError("เกิดข้อผิดพลาดระหว่างอัปโหลดรูปบิล");
    } finally {
      setUploadingReceipt(false);
    }
  }

  function handleClearReceipt() {
    if (receiptPreview) {
      URL.revokeObjectURL(receiptPreview);
    }
    setReceiptPath(null);
    setReceiptPreview(null);
  }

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
        receiptPath: type === "expense" ? receiptPath : null,
      });

      if (!res.ok) {
        setError(res.error ?? "บันทึกรายการไม่สำเร็จ");
        return;
      }
      onClose();
    });
  }

  return (
    <ModalSheet title="บันทึกรายรับ / รายจ่าย" maxWidth="md" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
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

          {type === "expense" ? (
            <div className="rounded-xl border border-[var(--color-border)] bg-slate-50 p-3">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-foreground)]">
                แนบรูปบิล / ใบเสร็จ (ไม่บังคับ · เฉพาะเจ้าของร้าน)
              </span>
              {receiptPreview ? (
                <div className="flex items-center gap-3">
                  <Image
                    src={receiptPreview}
                    alt="ตัวอย่างรูปบิล"
                    width={64}
                    height={64}
                    unoptimized
                    className="h-16 w-16 rounded-lg border border-[var(--color-border)] bg-white object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleClearReceipt}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-[var(--color-destructive)] hover:bg-red-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>ลบรูป</span>
                  </button>
                </div>
              ) : (
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border)] bg-white px-3 text-xs font-medium hover:bg-slate-100">
                  <Upload className="h-4 w-4" />
                  <span>
                    {uploadingReceipt ? "กำลังย่อและอัปโหลด..." : "ถ่าย / เลือกรูปบิล"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptUpload}
                    disabled={uploadingReceipt}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-[var(--color-destructive)]">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={isPending || uploadingReceipt}
            className="min-h-12 w-full cursor-pointer rounded-xl bg-[var(--color-primary)] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {isPending ? "กำลังบันทึก..." : "บันทึกรายการ"}
          </button>
        </form>
    </ModalSheet>
  );
}
