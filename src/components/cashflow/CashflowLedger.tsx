"use client";

import { useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Plus, Trash2, TrendingUp, TrendingDown, Wallet, ImageIcon } from "lucide-react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import {
  deleteTransactionAction,
  getReceiptSignedUrlAction,
} from "@/app/(app)/cashflow/actions";

const TransactionFormModal = dynamic(() =>
  import("@/components/cashflow/TransactionFormModal").then(
    (m) => m.TransactionFormModal
  )
);
import {
  filterItemsByBangkokDate,
  resolvePeriodRange,
  type ReportPeriod,
} from "@/lib/date-filter";
import { formatBaht, formatDateTimeTH } from "@/lib/format";
import type { Transaction, TransactionType } from "@/types/database";

interface CashflowLedgerProps {
  transactions: Transaction[];
  todayDate: string;
}

export function CashflowLedger({
  transactions,
  todayDate,
}: CashflowLedgerProps) {
  const [period, setPeriod] = useState<ReportPeriod>("month");
  const [customStart, setCustomStart] = useState(todayDate);
  const [customEnd, setCustomEnd] = useState(todayDate);
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");
  const [showModal, setShowModal] = useState(false);
  const [receiptViewer, setReceiptViewer] = useState<{
    title: string;
    url: string | null;
    error: string | null;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const { startDate, endDate } = useMemo(
    () => resolvePeriodRange(period, todayDate, customStart, customEnd),
    [period, todayDate, customStart, customEnd]
  );

  const periodTransactions = useMemo(
    () =>
      filterItemsByBangkokDate(
        transactions,
        (tx) => tx.occurred_at,
        startDate,
        endDate
      ),
    [transactions, startDate, endDate]
  );

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of periodTransactions) {
      const amt = Number(tx.amount);
      if (tx.type === "income") income += amt;
      else expense += amt;
    }
    return { income, expense, net: income - expense };
  }, [periodTransactions]);

  const filtered = useMemo(() => {
    if (typeFilter === "all") return periodTransactions;
    return periodTransactions.filter((tx) => tx.type === typeFilter);
  }, [periodTransactions, typeFilter]);

  function handleDelete(id: string) {
    startTransition(async () => {
      await deleteTransactionAction(id);
    });
  }

  function handleViewReceipt(tx: Transaction) {
    if (!tx.receipt_path) return;
    setReceiptViewer({ title: tx.category, url: null, error: null });
    startTransition(async () => {
      const res = await getReceiptSignedUrlAction(tx.receipt_path!);
      if (!res.ok || !res.url) {
        setReceiptViewer({
          title: tx.category,
          url: null,
          error: res.error ?? "เปิดรูปบิลไม่สำเร็จ",
        });
        return;
      }
      setReceiptViewer({ title: tx.category, url: res.url, error: null });
    });
  }

  return (
    <div className="animate-fade-in space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-[var(--color-foreground)]">
            รายรับ - รายจ่ายร้านค้า
          </h1>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            เฉพาะเจ้าของร้าน · ยอดขายหน้าร้านบันทึกให้อัตโนมัติ
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 text-xs font-semibold text-white transition-all duration-150 hover:bg-slate-800 active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span>จดเพิ่ม</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { key: "today", label: "วันนี้" },
            { key: "7d", label: "7 วันล่าสุด" },
            { key: "month", label: "เดือนนี้" },
            { key: "all", label: "ทั้งหมด" },
            { key: "custom", label: "กำหนดเอง" },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={period === item.key}
            onClick={() => setPeriod(item.key)}
            className={`min-h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-all duration-150 active:scale-95 ${
              period === item.key
                ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                : "border-[var(--color-border)] bg-white hover:bg-slate-50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {period === "custom" ? (
        <div className="animate-slide-up flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white p-3">
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            className="min-h-9 rounded-lg border border-[var(--color-border)] px-2.5 text-xs"
          />
          <span className="text-xs text-[var(--color-muted-foreground)]">
            ถึง
          </span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="min-h-9 rounded-lg border border-[var(--color-border)] px-2.5 text-xs"
          />
        </div>
      ) : null}

      <div key={period} className="animate-slide-up grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
          <div className="flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            <span>รายรับ</span>
          </div>
          <p className="tabular-nums mt-1 text-base font-bold text-emerald-700 sm:text-lg">
            {formatBaht(summary.income)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
          <div className="flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
            <TrendingDown className="h-3.5 w-3.5 text-red-600" />
            <span>รายจ่าย</span>
          </div>
          <p className="tabular-nums mt-1 text-base font-bold text-[var(--color-destructive)] sm:text-lg">
            {formatBaht(summary.expense)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
          <div className="flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
            <Wallet className="h-3.5 w-3.5 text-slate-600" />
            <span>คงเหลือ</span>
          </div>
          <p
            className={`tabular-nums mt-1 text-base font-bold sm:text-lg ${
              summary.net >= 0
                ? "text-[var(--color-foreground)]"
                : "text-[var(--color-destructive)]"
            }`}
          >
            {formatBaht(summary.net)}
          </p>
        </div>
      </div>

      <div className="flex gap-1.5">
        {(
          [
            { key: "all", label: `ทั้งหมด (${periodTransactions.length})` },
            { key: "income", label: "เฉพาะรายรับ" },
            { key: "expense", label: "เฉพาะรายจ่าย" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={typeFilter === tab.key}
            onClick={() => setTypeFilter(tab.key)}
            className={`min-h-8 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-all duration-150 active:scale-95 ${
              typeFilter === tab.key
                ? "border-[var(--color-primary)] bg-slate-900 text-white"
                : "border-[var(--color-border)] bg-white text-[var(--color-foreground)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-white p-8 text-center text-sm text-[var(--color-muted-foreground)]">
          ยังไม่มีรายการรับ-จ่ายในช่วงเวลานี้
        </div>
      ) : (
        <div key={`${period}-${typeFilter}`} className="animate-slide-up space-y-2">
          {filtered.map((tx) => {
            const isIncome = tx.type === "income";
            return (
              <div
                key={tx.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-white p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-[var(--color-foreground)]">
                      {tx.category}
                    </span>
                    {tx.is_auto ? (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        อัตโนมัติ
                      </span>
                    ) : null}
                    <span className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-500">
                      {tx.payment_method === "cash" ? "เงินสด" : "โอน"}
                    </span>
                    {tx.receipt_path ? (
                      <button
                        type="button"
                        onClick={() => handleViewReceipt(tx)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-200"
                      >
                        <ImageIcon className="h-3 w-3" />
                        <span>ดูบิล</span>
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[var(--color-muted-foreground)]">
                    {formatDateTimeTH(tx.occurred_at)}
                    {tx.note ? ` · ${tx.note}` : ""}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`tabular-nums text-sm font-bold ${
                      isIncome
                        ? "text-emerald-700"
                        : "text-[var(--color-destructive)]"
                    }`}
                  >
                    {isIncome ? "+" : "-"}
                    {formatBaht(Number(tx.amount), true)}
                  </span>
                  {!tx.is_auto ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDelete(tx.id)}
                      aria-label="ลบรายการ"
                      className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[var(--color-destructive)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal ? (
        <TransactionFormModal onClose={() => setShowModal(false)} />
      ) : null}

      {receiptViewer ? (
        <ModalSheet
          title={`รูปบิล: ${receiptViewer.title}`}
          maxWidth="md"
          onClose={() => setReceiptViewer(null)}
        >
          {receiptViewer.error ? (
            <p className="py-6 text-center text-sm text-[var(--color-destructive)]">
              {receiptViewer.error}
            </p>
          ) : !receiptViewer.url ? (
            <p className="py-10 text-center text-sm text-[var(--color-muted-foreground)]">
              กำลังโหลดรูปบิล...
            </p>
          ) : (
            <div className="flex justify-center">
              <Image
                src={receiptViewer.url}
                alt={`รูปบิล ${receiptViewer.title}`}
                width={800}
                height={1000}
                unoptimized
                className="max-h-[70dvh] w-auto rounded-xl border border-[var(--color-border)] object-contain"
              />
            </div>
          )}
        </ModalSheet>
      ) : null}
    </div>
  );
}
