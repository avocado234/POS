"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Calculator, Download } from "lucide-react";
import { CashflowBarChart } from "@/components/reports/CashflowBarChart";
import {
  calculateGrossProfit,
  summarizeCashflowPeriod,
} from "@/lib/daily-summary";
import { buildCsvWithBom } from "@/lib/csv";
import { formatBaht, formatDateTimeTH } from "@/lib/format";
import type { DailyClosing, SaleItem, Transaction } from "@/types/database";

const DailyCloseCard = dynamic(() =>
  import("@/components/reports/DailyCloseCard").then((m) => m.DailyCloseCard)
);

interface DailyCloseProps {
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
}

interface ReportsDashboardProps {
  transactions: Transaction[];
  saleItems: SaleItem[];
  salesCount: number;
  period: string;
  startDate: string;
  endDate: string;
  dailyCloseProps: DailyCloseProps;
}

export function ReportsDashboard({
  transactions,
  saleItems,
  salesCount,
  period,
  startDate,
  endDate,
  dailyCloseProps,
}: ReportsDashboardProps) {
  const router = useRouter();
  const [customStart, setCustomStart] = useState(startDate);
  const [customEnd, setCustomEnd] = useState(endDate);
  const [showDailyClose, setShowDailyClose] = useState(false);

  const summary = useMemo(
    () =>
      summarizeCashflowPeriod(
        transactions,
        period === "all" ? undefined : startDate,
        period === "all" ? undefined : endDate
      ),
    [transactions, period, startDate, endDate]
  );

  const profitSummary = useMemo(
    () => calculateGrossProfit(saleItems),
    [saleItems]
  );

  function selectPeriod(next: "today" | "7d" | "month" | "all" | "custom") {
    if (next === "custom") {
      router.push(
        `/reports?period=custom&start=${customStart}&end=${customEnd}`
      );
      return;
    }
    router.push(`/reports?period=${next}`);
  }

  function handleExportCsv() {
    const headers = [
      "วันที่-เวลา",
      "ประเภท",
      "หมวดหมู่",
      "จำนวนเงิน (บาท)",
      "ช่องทาง",
      "ที่มา",
      "หมายเหตุ",
    ];

    const rows = transactions.map((tx) => [
      formatDateTimeTH(tx.occurred_at),
      tx.type === "income" ? "รายรับ" : "รายจ่าย",
      tx.category,
      Number(tx.amount).toFixed(2),
      tx.payment_method === "cash" ? "เงินสด" : "โอน/พร้อมเพย์",
      tx.is_auto ? "อัตโนมัติ" : "บันทึกเอง",
      tx.note ?? "",
    ]);

    const csv = buildCsvWithBom(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `the-prow-report-${startDate}-to-${endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="animate-fade-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-[var(--color-foreground)]">
            สรุปผลประกอบการ
          </h1>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            รายรับ รายจ่าย กำไรขั้นต้น และส่งออก CSV
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDailyClose(true)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
          >
            <Calculator className="h-4 w-4" />
            <span>ปิดยอดวันนี้</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={transactions.length === 0}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-foreground)] hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-[var(--color-primary)]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 pt-1">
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
            onClick={() => selectPeriod(item.key)}
            className={`min-h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors ${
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
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white p-3">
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
          <button
            type="button"
            onClick={() => selectPeriod("custom")}
            className="min-h-9 cursor-pointer rounded-lg bg-[var(--color-primary)] px-3 text-xs font-medium text-white"
          >
            ดูรายงาน
          </button>
        </div>
      ) : null}

      <section className="rounded-2xl bg-[var(--color-primary)] p-4 text-white">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-slate-300">เงินคงเหลือสุทธิ</p>
            <p className="tabular-nums mt-1 text-2xl font-bold tracking-tight">
              {formatBaht(summary.net)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] text-slate-300">
              รับ {formatBaht(summary.income)} − จ่าย {formatBaht(summary.expense)}
            </p>
          </div>
          <div className="border-l border-white/15 pl-4">
            <p className="text-xs text-slate-300">
              กำไรจากการขาย ({profitSummary.marginPct}%)
            </p>
            <p className="tabular-nums mt-1 text-2xl font-bold tracking-tight text-emerald-400">
              {formatBaht(profitSummary.grossProfit)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] text-slate-300">
              ยอดขาย {formatBaht(profitSummary.totalRevenue)} · ทุน{" "}
              {formatBaht(profitSummary.totalCost)}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3.5">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            รายรับรวม
          </p>
          <p className="tabular-nums mt-1 text-base font-bold text-emerald-700 sm:text-lg">
            {formatBaht(summary.income)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3.5">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            รายจ่ายรวม
          </p>
          <p className="tabular-nums mt-1 text-base font-bold text-[var(--color-destructive)] sm:text-lg">
            {formatBaht(summary.expense)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3.5">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            บิลขายทั้งหมด
          </p>
          <p className="tabular-nums mt-1 text-base font-bold text-[var(--color-foreground)] sm:text-lg">
            {salesCount} บิล
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-[var(--color-border)] bg-white p-4">
        <h2 className="mb-2.5 text-sm font-semibold text-[var(--color-foreground)]">
          แนวโน้มรายรับ - รายจ่ายรายวัน
        </h2>
        <CashflowBarChart points={summary.chartPoints} />
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-foreground)]">
            สัดส่วนรายจ่ายตามหมวดหมู่
          </h2>
          {summary.categories.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--color-muted-foreground)]">
              ไม่มีรายจ่ายในช่วงเวลานี้
            </p>
          ) : (
            <div className="space-y-3">
              {summary.categories.map((cat) => (
                <div key={cat.category} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--color-foreground)]">
                      {cat.category}
                    </span>
                    <span className="tabular-nums text-[var(--color-muted-foreground)]">
                      {formatBaht(cat.amount)} ({cat.pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                      style={{ width: `${cat.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-foreground)]">
            เสื้อผ้าขายดี &amp; กำไรรายรายการ
          </h2>
          {profitSummary.byProduct.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--color-muted-foreground)]">
              ยังไม่มียอดขายในช่วงเวลานี้
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {profitSummary.byProduct.slice(0, 8).map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-medium text-[var(--color-foreground)]">
                      {item.name}
                    </p>
                    <p className="tabular-nums text-[11px] text-[var(--color-muted-foreground)]">
                      ขาย {item.qty} ตัว · ยอด {formatBaht(item.revenue)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="tabular-nums font-semibold text-emerald-700">
                      +{formatBaht(item.profit)}
                    </span>
                    <p className="tabular-nums text-[10px] text-[var(--color-muted-foreground)]">
                      ต้นทุน {formatBaht(item.cost)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {showDailyClose ? (
        <DailyCloseCard
          {...dailyCloseProps}
          onClose={() => setShowDailyClose(false)}
        />
      ) : null}
    </div>
  );
}
