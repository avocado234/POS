"use client";

import { useState, useTransition } from "react";
import {
  Calculator,
  Check,
  Copy,
  Send,
  History,
  X,
} from "lucide-react";
import {
  saveDailyClosingAction,
  sendTodayLineSummaryAction,
} from "@/app/(app)/reports/actions";
import {
  calculateDailyCashSummary,
  formatDailyLineSummary,
} from "@/lib/daily-summary";
import { formatBaht, formatDateTH } from "@/lib/format";
import type { DailyClosing } from "@/types/database";

interface DailyCloseCardProps {
  todayDate: string;
  storeName: string;
  todaySalesCount: number;
  todayCashSales: number;
  todayTransferSales: number;
  todayCashExpenses: number;
  todayTotalExpenses: number;
  todayNetCashflow: number;
  todayGrossProfit: number;
  todayItemsSold: Array<{ name: string; qty: number; revenue: number }>;
  existingClosing: DailyClosing | null;
  recentClosings: DailyClosing[];
  lineConfigured: boolean;
  onClose: () => void;
}

export function DailyCloseCard({
  todayDate,
  storeName,
  todaySalesCount,
  todayCashSales,
  todayTransferSales,
  todayCashExpenses,
  todayTotalExpenses,
  todayNetCashflow,
  todayGrossProfit,
  todayItemsSold,
  existingClosing,
  recentClosings,
  lineConfigured,
  onClose,
}: DailyCloseCardProps) {
  const [openingStr, setOpeningStr] = useState(
    existingClosing ? String(existingClosing.opening_cash) : "0"
  );
  const [actualStr, setActualStr] = useState(
    existingClosing ? String(existingClosing.actual_cash) : ""
  );
  const [note, setNote] = useState(existingClosing?.note ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  const openingCash = Math.max(Number(openingStr) || 0, 0);
  const hasActual = actualStr.trim() !== "";
  const actualCash = Math.max(Number(actualStr) || 0, 0);

  const cashSummary = calculateDailyCashSummary({
    openingCash,
    cashSales: todayCashSales,
    cashExpenses: todayCashExpenses,
    actualCash: hasActual ? actualCash : openingCash + todayCashSales - todayCashExpenses,
  });

  function handleSave(sendLine: boolean) {
    setMsg(null);
    setErr(null);
    if (!hasActual) {
      setErr("กรุณากรอกยอดเงินสดที่นับได้จริงในลิ้นชัก");
      return;
    }

    startTransition(async () => {
      const res = await saveDailyClosingAction({
        closingDate: todayDate,
        openingCash,
        actualCash,
        note: note.trim() || undefined,
        sendLine,
      });

      if (!res.ok) {
        setErr(res.error ?? "บันทึกปิดยอดไม่สำเร็จ");
        return;
      }

      setMsg(
        res.lineSent
          ? "บันทึกปิดยอดวันนี้และส่งสรุปเข้า LINE เรียบร้อยแล้ว"
          : "บันทึกปิดยอดเงินสดวันนี้เรียบร้อยแล้ว"
      );
    });
  }

  function handleSendLineOnly() {
    setMsg(null);
    setErr(null);
    startTransition(async () => {
      const res = await sendTodayLineSummaryAction();
      if (!res.ok) {
        setErr(res.error ?? "ส่งสรุปเข้า LINE ไม่สำเร็จ");
        return;
      }
      setMsg("ส่งสรุปยอดขายวันนี้เข้า LINE เรียบร้อยแล้ว");
    });
  }

  async function handleCopySummary() {
    const text = formatDailyLineSummary({
      storeName,
      dateLabel: formatDateTH(`${todayDate}T12:00:00+07:00`),
      salesCount: todaySalesCount,
      totalSales: todayCashSales + todayTransferSales,
      cashSales: todayCashSales,
      transferSales: todayTransferSales,
      totalExpenses: todayTotalExpenses,
      netCashflow: todayNetCashflow,
      grossProfit: todayGrossProfit,
      itemsSold: todayItemsSold,
      closing: hasActual
        ? {
            expectedCash: cashSummary.expectedCash,
            actualCash,
            diff: cashSummary.diff,
          }
        : null,
    });

    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="เช็คเงินสดและปิดยอดประจำวัน"
    >
      <div className="animate-sheet-up flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[var(--color-primary)]" />
            <h2 className="text-base font-bold text-[var(--color-foreground)]">
              เช็คเงินสด &amp; ปิดยอดประจำวัน
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {formatDateTH(`${todayDate}T12:00:00+07:00`)}
            </span>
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

        <div className="flex-1 space-y-3 overflow-y-auto p-4">

      {/* Simple step-by-step equation for store owners */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3 text-xs sm:grid-cols-4">
        <div>
          <p className="text-[var(--color-muted-foreground)]">+ ขายเงินสดวันนี้</p>
          <p className="tabular-nums mt-0.5 text-sm font-bold text-emerald-700">
            {formatBaht(todayCashSales)}
          </p>
        </div>
        <div>
          <p className="text-[var(--color-muted-foreground)]">− จ่ายเงินสดวันนี้</p>
          <p className="tabular-nums mt-0.5 text-sm font-bold text-[var(--color-destructive)]">
            {formatBaht(todayCashExpenses)}
          </p>
        </div>
        <div>
          <p className="text-[var(--color-muted-foreground)]">= เงินสดที่ควรมี</p>
          <p className="tabular-nums mt-0.5 text-sm font-bold text-[var(--color-foreground)]">
            {formatBaht(cashSummary.expectedCash)}
          </p>
        </div>
        <div>
          <p className="text-[var(--color-muted-foreground)]">ยอดโอน/QR วันนี้</p>
          <p className="tabular-nums mt-0.5 text-sm font-bold text-sky-700">
            {formatBaht(todayTransferSales)}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="opening-cash"
            className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
          >
            เงินทอนตั้งต้นเปิดร้าน (บาท)
          </label>
          <input
            id="opening-cash"
            type="number"
            min={0}
            inputMode="decimal"
            value={openingStr}
            onChange={(e) => setOpeningStr(e.target.value)}
            className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-base font-semibold focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="actual-cash"
            className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
          >
            เงินสดที่นับได้จริงในลิ้นชัก (บาท)
          </label>
          <input
            id="actual-cash"
            type="number"
            min={0}
            inputMode="decimal"
            value={actualStr}
            onChange={(e) => setActualStr(e.target.value)}
            placeholder={String(cashSummary.expectedCash)}
            className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-base font-bold focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>
      </div>

      {hasActual ? (
        <div
          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold ${
            cashSummary.status === "exact"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : cashSummary.status === "over"
                ? "border-sky-200 bg-sky-50 text-sky-800"
                : "border-red-200 bg-red-50 text-[var(--color-destructive)]"
          }`}
        >
          <span>ผลการนับเงินสด</span>
          <span className="tabular-nums">
            {cashSummary.status === "exact"
              ? "ตรงพอดี (฿0)"
              : cashSummary.status === "over"
                ? `เงินเกิน +${formatBaht(cashSummary.diff, true)}`
                : `เงินขาด ${formatBaht(cashSummary.diff, true)}`}
          </span>
        </div>
      ) : null}

      <div>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="หมายเหตุปิดร้าน (ไม่บังคับ)"
          className="min-h-10 w-full rounded-lg border border-[var(--color-border)] px-3 text-xs focus:border-[var(--color-primary)] focus:outline-none"
        />
      </div>

      {err ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[var(--color-destructive)]">
          {err}
        </div>
      ) : null}
      {msg ? (
        <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <Check className="h-4 w-4" />
          <span>{msg}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => handleSave(false)}
          className="min-h-10 flex-1 cursor-pointer rounded-xl bg-[var(--color-primary)] px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
        >
          บันทึกปิดยอดวันนี้
        </button>

        {lineConfigured ? (
          <button
            type="button"
            disabled={isPending}
            onClick={hasActual ? () => handleSave(true) : handleSendLineOnly}
            className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--color-accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            <span>ส่งสรุปเข้า LINE</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={handleCopySummary}
          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-foreground)] hover:bg-slate-50"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              <span>คัดลอกแล้ว</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>คัดลอกส่ง LINE</span>
            </>
          )}
        </button>
      </div>

      {recentClosings.length > 0 ? (
        <div className="border-t border-[var(--color-border)] pt-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted-foreground)]">
            <History className="h-3.5 w-3.5" />
            <span>ประวัติปิดยอดล่าสุด</span>
          </div>
          <div className="divide-y divide-[var(--color-border)]">
            {recentClosings.slice(0, 5).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between py-1.5 text-xs"
              >
                <span className="text-[var(--color-foreground)]">
                  {formatDateTH(`${c.closing_date}T12:00:00+07:00`)}
                </span>
                <div className="tabular-nums flex items-center gap-3">
                  <span className="text-[var(--color-muted-foreground)]">
                    นับจริง {formatBaht(Number(c.actual_cash))}
                  </span>
                  <span
                    className={
                      Math.abs(Number(c.cash_diff)) < 0.01
                        ? "font-semibold text-emerald-700"
                        : Number(c.cash_diff) > 0
                          ? "font-semibold text-sky-700"
                          : "font-semibold text-[var(--color-destructive)]"
                    }
                  >
                    {Math.abs(Number(c.cash_diff)) < 0.01
                      ? "ตรง"
                      : Number(c.cash_diff) > 0
                        ? `+${formatBaht(Number(c.cash_diff))}`
                        : formatBaht(Number(c.cash_diff))}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
        </div>
      </div>
    </div>
  );
}
