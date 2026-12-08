"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Calculator, Download, TrendingUp } from "lucide-react";
import {
  CashflowBarChart,
  type DailyCashflowPoint,
} from "@/components/reports/CashflowBarChart";
import { calculateGrossProfit } from "@/lib/daily-summary";
import { buildCsvWithBom } from "@/lib/csv";
import { formatBaht, formatDateTimeTH, getBangkokDateStr } from "@/lib/format";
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

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    const expenseByCategory = new Map<string, number>();
    const dailyMap = new Map<string, { income: number; expense: number }>();

    for (const tx of transactions) {
      const amount = Number(tx.amount);
      const dayKey = getBangkokDateStr(new Date(tx.occurred_at));
      const dayEntry = dailyMap.get(dayKey) ?? { income: 0, expense: 0 };

      if (tx.type === "income") {
        income += amount;
        dayEntry.income += amount;
      } else {
        expense += amount;
        dayEntry.expense += amount;
        expenseByCategory.set(
          tx.category,
          (expenseByCategory.get(tx.category) ?? 0) + amount
        );
      }
      dailyMap.set(dayKey, dayEntry);
    }

    const chartPoints: DailyCashflowPoint[] = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, val]) => ({
        date,
        label: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
        income: val.income,
        expense: val.expense,
      }));

    const categories = Array.from(expenseByCategory.entries())
      .sort(([, a], [, b]) => b - a)
      .map(([category, amount]) => ({
        category,
        amount,
        pct: expense > 0 ? Math.round((amount / expense) * 100) : 0,
      }));

    return {
      income,
      expense,
      net: income - expense,
      chartPoints,
      categories,
    };
  }, [transactions]);

  const profitSummary = useMemo(
    () => calculateGrossProfit(saleItems),
    [saleItems]
  );

  function selectPeriod(next: "today" | "7d" | "month" | "custom") {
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
    link.download = `clothpos-report-${startDate}-to-${endDate}.csv`;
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

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3.5">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            รายรับรวม
          </p>
          <p className="tabular-nums mt-1 text-lg font-bold text-emerald-700">
            {formatBaht(summary.income)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3.5">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            รายจ่ายรวม
          </p>
          <p className="tabular-nums mt-1 text-lg font-bold text-[var(--color-destructive)]">
            {formatBaht(summary.expense)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3.5">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            กระแสเงินสดสุทธิ
          </p>
          <p
            className={`tabular-nums mt-1 text-lg font-bold ${
              summary.net >= 0
                ? "text-[var(--color-foreground)]"
                : "text-[var(--color-destructive)]"
            }`}
          >
            {formatBaht(summary.net)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3.5">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            จำนวนบิลขาย
          </p>
          <p className="tabular-nums mt-1 text-lg font-bold text-[var(--color-foreground)]">
            {salesCount} บิล
          </p>
        </div>
      </div>

      {/* Gross Profit Card */}
      <section className="rounded-xl border border-[var(--color-border)] bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-700" />
            <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
              กำไรขั้นต้นจากการขาย (หักต้นทุนต่อตัว)
            </h2>
          </div>
          <span className="tabular-nums rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
            อัตรากำไร {profitSummary.marginPct}%
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3 text-center text-xs">
          <div>
            <p className="text-[var(--color-muted-foreground)]">ยอดขายสินค้า</p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-[var(--color-foreground)]">
              {formatBaht(profitSummary.totalRevenue)}
            </p>
          </div>
          <div>
            <p className="text-[var(--color-muted-foreground)]">− ต้นทุนสินค้า</p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-slate-700">
              {formatBaht(profitSummary.totalCost)}
            </p>
          </div>
          <div>
            <p className="text-[var(--color-muted-foreground)]">= กำไรขั้นต้น</p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-emerald-700">
              {formatBaht(profitSummary.grossProfit)}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-[var(--color-border)] bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold text-[var(--color-foreground)]">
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
