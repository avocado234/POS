"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import {
  X,
  Minus,
  Plus,
  Banknote,
  QrCode,
  CheckCircle2,
  Trash2,
  Split,
} from "lucide-react";
import { PromptPayQr } from "@/components/PromptPayQr";
import { createSaleAction } from "@/app/(app)/pos/actions";
import { formatBaht } from "@/lib/format";
import { formatProductWithVariant, getCartItemKey } from "@/lib/variants";
import type { CartItem, SalePaymentMethod } from "@/types/database";

interface CheckoutSheetProps {
  items: CartItem[];
  initialDiscount?: number;
  initialNote?: string;
  promptpayId: string | null;
  promptpayName: string | null;
  bankQrUrl: string | null;
  onUpdateQty: (productId: string, qty: number) => void;
  onUpdatePrice: (productId: string, price: number) => void;
  onRemoveItem: (productId: string) => void;
  onClose: () => void;
  onSuccess: () => void;
}

export function CheckoutSheet({
  items,
  initialDiscount = 0,
  initialNote = "",
  promptpayId,
  promptpayName,
  bankQrUrl,
  onUpdateQty,
  onUpdatePrice,
  onRemoveItem,
  onClose,
  onSuccess,
}: CheckoutSheetProps) {
  const [discountStr, setDiscountStr] = useState(
    initialDiscount > 0 ? String(initialDiscount) : ""
  );
  const [paymentMethod, setPaymentMethod] = useState<SalePaymentMethod>("cash");
  const [qrMode, setQrMode] = useState<"promptpay" | "bank">(
    !promptpayId && bankQrUrl ? "bank" : "promptpay"
  );
  const [transferAmountStr, setTransferAmountStr] = useState("");
  const [cashReceivedStr, setCashReceivedStr] = useState("");
  const [note, setNote] = useState(initialNote);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    receiptNo: string;
    total: number;
    cashAmount: number;
    transferAmount: number;
    changeAmount: number;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const subtotal = items.reduce(
    (sum, item) => sum + item.qty * item.unitPrice,
    0
  );
  const discount = Math.min(Math.max(Number(discountStr) || 0, 0), subtotal);
  const total = Math.max(subtotal - discount, 0);
  const transferAmount =
    paymentMethod === "split"
      ? Math.min(Math.max(Number(transferAmountStr) || 0, 0), total)
      : paymentMethod === "transfer"
        ? total
        : 0;
  const cashDue =
    paymentMethod === "split"
      ? Math.max(total - transferAmount, 0)
      : paymentMethod === "cash"
        ? total
        : 0;
  const cashReceived = Number(cashReceivedStr) || 0;
  const changeAmount =
    paymentMethod === "cash" || paymentMethod === "split"
      ? Math.max(cashReceived - cashDue, 0)
      : 0;

  function handleConfirm() {
    setError(null);
    if (paymentMethod === "cash" && cashReceived < total) {
      setError("ยอดเงินสดที่รับมาน้อยกว่ายอดชำระ");
      return;
    }
    if (paymentMethod === "split") {
      if (transferAmount <= 0 || transferAmount >= total) {
        setError("ยอดโอนสำหรับจ่ายผสมต้องมากกว่า 0 และน้อยกว่ายอดสุทธิ");
        return;
      }
      if (cashReceived < cashDue) {
        setError("ยอดเงินสดที่รับมาน้อยกว่าส่วนเงินสดที่ต้องจ่าย");
        return;
      }
    }

    startTransition(async () => {
      const res = await createSaleAction({
        items: items.map((item) => ({
          product_id: item.productId,
          variant_id: item.variantId ?? null,
          qty: item.qty,
          unit_price: item.unitPrice,
        })),
        discount,
        payment_method: paymentMethod,
        cash_received: paymentMethod === "transfer" ? null : cashReceived,
        transfer_amount: paymentMethod === "split" ? transferAmount : null,
        note: note.trim() || undefined,
      });

      if (!res.ok) {
        setError(res.error ?? "บันทึกการขายไม่สำเร็จ");
        return;
      }

      setReceipt({
        receiptNo: res.receiptNo ?? "",
        total: res.total ?? total,
        cashAmount: cashDue,
        transferAmount,
        changeAmount: res.changeAmount ?? 0,
      });
    });
  }

  function handleDone() {
    onSuccess();
    onClose();
  }

  const content = (
    <div
      className="animate-fade-in fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="สรุปบิลและชำระเงิน"
    >
      <div className="animate-sheet-up flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl bg-[var(--color-card)] pb-[env(safe-area-inset-bottom)] sm:rounded-2xl sm:pb-0">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3.5">
          <h2 className="text-base font-semibold text-[var(--color-foreground)]">
            {receipt ? "บันทึกการขายสำเร็จ" : "สรุปบิลและรับชำระเงิน"}
          </h2>
          <button
            type="button"
            onClick={receipt ? handleDone : onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--color-muted-foreground)] hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {receipt ? (
          <div className="flex flex-col items-center p-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-[var(--color-accent)]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <p className="text-sm font-medium text-[var(--color-muted-foreground)]">
              เลขที่บิล {receipt.receiptNo}
            </p>
            <p className="tabular-nums mt-1 text-3xl font-bold text-[var(--color-foreground)]">
              {formatBaht(receipt.total, true)}
            </p>
            {discount > 0 ? (
              <p className="tabular-nums mt-1 text-xs text-red-600">
                ลดราคาท้ายบิล: −{formatBaht(discount, true)}
              </p>
            ) : null}
            {paymentMethod === "cash" ? (
              <p className="tabular-nums mt-2 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-[var(--color-foreground)]">
                เงินทอน: {formatBaht(receipt.changeAmount, true)}
              </p>
            ) : paymentMethod === "split" ? (
              <div className="mt-2 space-y-1 text-sm">
                <p className="tabular-nums text-emerald-700">
                  โอน {formatBaht(receipt.transferAmount, true)} + เงินสด{" "}
                  {formatBaht(receipt.cashAmount, true)}
                </p>
                <p className="tabular-nums rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                  เงินทอน: {formatBaht(receipt.changeAmount, true)}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-emerald-700">
                ชำระผ่านโอนเงิน / พร้อมเพย์เรียบร้อยแล้ว
              </p>
            )}
            <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
              ระบบได้ตัดสต็อกสินค้าและบันทึกรายรับให้อัตโนมัติแล้ว
            </p>
            <button
              type="button"
              onClick={handleDone}
              className="mt-6 min-h-12 w-full cursor-pointer rounded-xl bg-[var(--color-primary)] font-medium text-white hover:bg-slate-800"
            >
              ขายบิลถัดไป
            </button>
          </div>
        ) : (
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            <div className="space-y-2.5">
              {items.map((item) => {
                const itemKey =
                  item.key ?? getCartItemKey(item.productId, item.variantId);
                const displayName = formatProductWithVariant(
                  item.name,
                  item.variantLabel
                );
                return (
                <div
                  key={itemKey}
                  className="rounded-xl border border-[var(--color-border)] bg-slate-50/70 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium text-[var(--color-foreground)]">
                      {displayName}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(itemKey)}
                      aria-label={`ลบ ${displayName}`}
                      className="cursor-pointer p-1 text-slate-400 hover:text-[var(--color-destructive)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      <label className="text-xs text-[var(--color-muted-foreground)]">
                        ราคา/ตัว
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        inputMode="decimal"
                        value={item.unitPrice}
                        onChange={(e) =>
                          onUpdatePrice(
                            itemKey,
                            Math.max(Number(e.target.value) || 0, 0)
                          )
                        }
                        className="tabular-nums h-9 w-24 rounded-lg border border-[var(--color-border)] bg-white px-2 text-right text-sm font-medium focus:border-[var(--color-primary)] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQty(itemKey, item.qty - 1)
                        }
                        aria-label="ลดจำนวน"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--color-border)] bg-white hover:bg-slate-100"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="tabular-nums w-8 text-center text-sm font-semibold">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQty(
                            itemKey,
                            Math.min(item.qty + 1, item.maxStock)
                          )
                        }
                        disabled={item.qty >= item.maxStock}
                        aria-label="เพิ่มจำนวน"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--color-border)] bg-white hover:bg-slate-100 disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>

            <div className="space-y-2 rounded-xl border border-[var(--color-border)] bg-white p-3.5 text-sm">
              <div className="flex items-center justify-between text-[var(--color-muted-foreground)]">
                <span>รวมค่าสินค้า</span>
                <span className="tabular-nums font-medium text-[var(--color-foreground)]">
                  {formatBaht(subtotal, true)}
                </span>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="bill-discount"
                    className="font-medium text-[var(--color-foreground)]"
                  >
                    ราคาที่ลด / ส่วนลดท้ายบิล (บาท)
                  </label>
                  <input
                    id="bill-discount"
                    type="number"
                    min={0}
                    inputMode="decimal"
                    placeholder="0"
                    value={discountStr}
                    onChange={(e) => setDiscountStr(e.target.value)}
                    className="tabular-nums h-10 w-32 rounded-lg border border-[var(--color-border)] px-3 text-right text-base font-semibold text-red-600 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {[20, 50, 100].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setDiscountStr(String(Math.min(preset, subtotal)))
                      }
                      className="tabular-nums cursor-pointer rounded-lg border border-[var(--color-border)] bg-slate-50 px-2.5 py-1 text-xs font-medium text-[var(--color-foreground)] hover:bg-slate-100"
                    >
                      −฿{preset}
                    </button>
                  ))}
                  {discount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setDiscountStr("")}
                      className="cursor-pointer rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-100"
                    >
                      ล้าง
                    </button>
                  ) : null}
                </div>
              </div>
              {discount > 0 ? (
                <div className="flex items-center justify-between text-xs text-red-600">
                  <span>ส่วนลดท้ายบิล</span>
                  <span className="tabular-nums font-semibold">
                    −{formatBaht(discount, true)}
                  </span>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-2 text-base font-bold">
                <span>ยอดสุทธิ</span>
                <span className="tabular-nums text-lg text-[var(--color-accent)]">
                  {formatBaht(total, true)}
                </span>
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-medium text-[var(--color-muted-foreground)]">
                วิธีชำระเงิน
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("cash")}
                  className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors sm:text-sm ${
                    paymentMethod === "cash"
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                      : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-slate-50"
                  }`}
                >
                  <Banknote className="h-4 w-4" />
                  <span>เงินสด</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("transfer")}
                  className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors sm:text-sm ${
                    paymentMethod === "transfer"
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                      : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-slate-50"
                  }`}
                >
                  <QrCode className="h-4 w-4" />
                  <span>โอน / QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("split")}
                  className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors sm:text-sm ${
                    paymentMethod === "split"
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                      : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-slate-50"
                  }`}
                >
                  <Split className="h-4 w-4" />
                  <span>จ่ายผสม</span>
                </button>
              </div>
            </div>

            {paymentMethod === "split" ? (
              <div className="space-y-3 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="split-transfer-amount"
                    className="text-xs font-medium text-[var(--color-foreground)]"
                  >
                    ยอดโอน (บาท)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setTransferAmountStr(String(Math.floor(total / 2)))
                      }
                      className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-100"
                    >
                      ครึ่งหนึ่ง
                    </button>
                    <input
                      id="split-transfer-amount"
                      type="number"
                      min={1}
                      max={Math.max(total - 1, 1)}
                      step="1"
                      inputMode="decimal"
                      placeholder="0"
                      value={transferAmountStr}
                      onChange={(e) => setTransferAmountStr(e.target.value)}
                      className="tabular-nums h-10 w-28 rounded-lg border border-[var(--color-border)] bg-white px-2.5 text-right text-base font-semibold focus:border-[var(--color-primary)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs">
                  <span className="text-[var(--color-muted-foreground)]">
                    โอน{" "}
                    <strong className="tabular-nums text-[var(--color-foreground)]">
                      {formatBaht(transferAmount, true)}
                    </strong>
                  </span>
                  <span className="text-[var(--color-muted-foreground)]">
                    เงินสดที่ต้องจ่าย{" "}
                    <strong className="tabular-nums text-emerald-700">
                      {formatBaht(cashDue, true)}
                    </strong>
                  </span>
                </div>

                {transferAmount > 0 ? (
                  <div className="space-y-2">
                    {bankQrUrl ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setQrMode("promptpay")}
                          className={`min-h-9 cursor-pointer rounded-lg border text-xs font-medium transition-colors ${
                            qrMode === "promptpay"
                              ? "border-[var(--color-primary)] bg-slate-900 text-white"
                              : "border-[var(--color-border)] bg-white text-[var(--color-foreground)]"
                          }`}
                        >
                          พร้อมเพย์ (ฝังยอด)
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrMode("bank")}
                          className={`min-h-9 cursor-pointer rounded-lg border text-xs font-medium transition-colors ${
                            qrMode === "bank"
                              ? "border-[var(--color-primary)] bg-slate-900 text-white"
                              : "border-[var(--color-border)] bg-white text-[var(--color-foreground)]"
                          }`}
                        >
                          QR ธนาคารร้าน
                        </button>
                      </div>
                    ) : null}

                    {qrMode === "bank" && bankQrUrl ? (
                      <div className="flex flex-col items-center rounded-xl border border-[var(--color-border)] bg-white p-3">
                        <Image
                          src={bankQrUrl}
                          alt="QR ธนาคารสำหรับรับโอนเงิน"
                          width={180}
                          height={180}
                          className="max-h-44 w-auto rounded-lg object-contain"
                        />
                        <p className="tabular-nums mt-1.5 text-sm font-bold text-[var(--color-foreground)]">
                          ยอดโอน {formatBaht(transferAmount, true)}
                        </p>
                      </div>
                    ) : (
                      <PromptPayQr
                        promptpayId={promptpayId}
                        accountName={promptpayName}
                        amount={transferAmount}
                      />
                    )}
                  </div>
                ) : null}

                <div className="space-y-2 border-t border-[var(--color-border)] pt-2.5">
                  <label
                    htmlFor="cash-received"
                    className="block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    รับเงินสดมา (บาท)
                  </label>
                  <input
                    id="cash-received"
                    type="number"
                    min={0}
                    inputMode="decimal"
                    placeholder={String(cashDue)}
                    value={cashReceivedStr}
                    onChange={(e) => setCashReceivedStr(e.target.value)}
                    className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-right text-lg font-semibold focus:border-[var(--color-primary)] focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCashReceivedStr(String(cashDue))}
                      className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100"
                    >
                      พอดี ({formatBaht(cashDue)})
                    </button>
                    {[100, 500, 1000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCashReceivedStr(String(preset))}
                        className="tabular-nums cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100"
                      >
                        ฿{preset.toLocaleString()}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-1 text-sm">
                    <span className="text-[var(--color-muted-foreground)]">
                      เงินทอน
                    </span>
                    <span className="tabular-nums text-base font-bold text-[var(--color-foreground)]">
                      {formatBaht(changeAmount, true)}
                    </span>
                  </div>
                </div>
              </div>
            ) : paymentMethod === "cash" ? (
              <div className="space-y-2.5 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3.5">
                <label
                  htmlFor="cash-received"
                  className="block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  รับเงินสดมา (บาท)
                </label>
                <input
                  id="cash-received"
                  type="number"
                  min={0}
                  inputMode="decimal"
                  placeholder={String(total)}
                  value={cashReceivedStr}
                  onChange={(e) => setCashReceivedStr(e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-right text-lg font-semibold focus:border-[var(--color-primary)] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashReceivedStr(String(total))}
                    className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100"
                  >
                    พอดี ({formatBaht(total)})
                  </button>
                  {[100, 500, 1000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCashReceivedStr(String(preset))}
                      className="tabular-nums cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100"
                    >
                      ฿{preset.toLocaleString()}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1 text-sm">
                  <span className="text-[var(--color-muted-foreground)]">
                    เงินทอน
                  </span>
                  <span className="tabular-nums text-base font-bold text-[var(--color-foreground)]">
                    {formatBaht(changeAmount, true)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {bankQrUrl ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setQrMode("promptpay")}
                      className={`min-h-9 cursor-pointer rounded-lg border text-xs font-medium transition-colors ${
                        qrMode === "promptpay"
                          ? "border-[var(--color-primary)] bg-slate-900 text-white"
                          : "border-[var(--color-border)] bg-white text-[var(--color-foreground)]"
                      }`}
                    >
                      พร้อมเพย์ (ฝังยอด)
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrMode("bank")}
                      className={`min-h-9 cursor-pointer rounded-lg border text-xs font-medium transition-colors ${
                        qrMode === "bank"
                          ? "border-[var(--color-primary)] bg-slate-900 text-white"
                          : "border-[var(--color-border)] bg-white text-[var(--color-foreground)]"
                      }`}
                    >
                      QR ธนาคารร้าน
                    </button>
                  </div>
                ) : null}

                {qrMode === "bank" && bankQrUrl ? (
                  <div className="flex flex-col items-center rounded-xl border border-[var(--color-border)] bg-white p-4">
                    <span className="mb-2 rounded-md bg-slate-800 px-3 py-1 text-xs font-semibold text-white">
                      QR บัญชีธนาคารร้าน
                    </span>
                    <Image
                      src={bankQrUrl}
                      alt="QR ธนาคารสำหรับรับโอนเงิน"
                      width={224}
                      height={224}
                      className="max-h-56 w-auto rounded-lg object-contain"
                    />
                    <p className="tabular-nums mt-2 text-lg font-bold text-[var(--color-foreground)]">
                      ยอดโอน {formatBaht(total, true)}
                    </p>
                  </div>
                ) : (
                  <PromptPayQr
                    promptpayId={promptpayId}
                    accountName={promptpayName}
                    amount={total}
                  />
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="sale-note"
                className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                หมายเหตุบิล (ไม่บังคับ)
              </label>
              <input
                id="sale-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น ลูกค้าประจำ / ใส่ถุงแยก"
                className="min-h-10 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>

            {error ? (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-[var(--color-destructive)]"
              >
                {error}
              </div>
            ) : null}
          </div>
        )}

        {!receipt ? (
          <div className="border-t border-[var(--color-border)] p-4">
            <button
              type="button"
              disabled={isPending || items.length === 0}
              onClick={handleConfirm}
              className="flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--color-accent)] px-4 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending
                ? "กำลังบันทึกบิล..."
                : `ยืนยันรับเงิน ${formatBaht(total, true)}`}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );

  if (typeof document === "undefined") {
    return content;
  }

  return createPortal(content, document.body);
}
