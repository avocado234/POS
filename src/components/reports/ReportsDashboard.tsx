"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, Package, ShieldCheck } from "lucide-react";
import { CashflowBarChart } from "@/components/reports/CashflowBarChart";
import {
  calculateGrossProfit,
  summarizeCashflowPeriod,
} from "@/lib/daily-summary";
import {
  filterItemsByBangkokDate,
  resolvePeriodRange,
  type ReportPeriod,
} from "@/lib/date-filter";
import type { InventoryValuation } from "@/lib/inventory-metrics";
import { buildReportCsv } from "@/lib/report-csv";
import { formatBaht } from "@/lib/format";
import type { Sale, SaleItem, Transaction } from "@/types/database";

interface ReportsDashboardProps {
  transactions: Transaction[];
  sales: Sale[];
  todayDate: string;
  storeName: string;
  inventoryValuation: InventoryValuation;
  deadStockCount: number;
}

export function ReportsDashboard({
  transactions,
  sales,
  todayDate,
  storeName,
  inventoryValuation,
  deadStockCount,
}: ReportsDashboardProps) {
  const [period, setPeriod] = useState<ReportPeriod>("7d");
  const [customStart, setCustomStart] = useState(todayDate);
  const [customEnd, setCustomEnd] = useState(todayDate);

  const { startDate, endDate } = useMemo(
    () => resolvePeriodRange(period, todayDate, customStart, customEnd),
    [period, todayDate, customStart, customEnd]
  );

  const filteredTransactions = useMemo(
    () =>
      filterItemsByBangkokDate(
        transactions,
        (tx) => tx.occurred_at,
        startDate,
        endDate
      ),
    [transactions, startDate, endDate]
  );

  const filteredSales = useMemo(
    () =>
      filterItemsByBangkokDate(sales, (s) => s.created_at, startDate, endDate),
    [sales, startDate, endDate]
  );

  const { filteredSaleItems, filteredDiscount } = useMemo(() => {
    const items: SaleItem[] = [];
    let discountSum = 0;
    for (const sale of filteredSales) {
      discountSum += Number(sale.discount || 0);
      if (sale.sale_items) items.push(...sale.sale_items);
    }
    return { filteredSaleItems: items, filteredDiscount: discountSum };
  }, [filteredSales]);

  const summary = useMemo(
    () => summarizeCashflowPeriod(filteredTransactions, startDate, endDate),
    [filteredTransactions, startDate, endDate]
  );

  const profitSummary = useMemo(
    () => calculateGrossProfit(filteredSaleItems, filteredDiscount),
    [filteredSaleItems, filteredDiscount]
  );

  function handleExportCsv() {
    const csv = buildReportCsv({
      storeName,
      startDate,
      endDate,
      transactions: filteredTransactions,
      sales: filteredSales,
      summary,
      profitSummary,
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `the-prow-report-${startDate ?? "all"}-to-${endDate ?? "now"}.csv`;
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
            onClick={handleExportCsv}
            disabled={filteredTransactions.length === 0}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-foreground)] transition-all duration-150 hover:bg-slate-50 active:scale-95 disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-[var(--color-primary)]" />
            <span>Export CSV</span>
          </button>
          <Link
            href="/reports/audit"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-foreground)] transition-all duration-150 hover:bg-slate-50 active:scale-95"
          >
            <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" />
            <span>ประวัติพนักงาน</span>
          </Link>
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

      <section
        key={`hero-${period}`}
        className="animate-slide-up rounded-2xl bg-[var(--color-primary)] p-4 text-white"
      >
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-slate-300">เงินคงเหลือสุทธิ</p>
            <p className="tabular-nums mt-1 text-2xl font-bold tracking-tight">
              {formatBaht(summary.net)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] text-slate-300">
              รับ {formatBaht(summary.income)} − จ่าย{" "}
              {formatBaht(summary.expense)}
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

      <div key={`kpi-${period}`} className="animate-slide-up grid grid-cols-3 gap-2.5">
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
            {filteredSales.length} บิล
          </p>
        </div>
      </div>

      <section className="animate-slide-up rounded-xl border border-[var(--color-border)] bg-white p-4">
        <h2 className="mb-2.5 text-sm font-semibold text-[var(--color-foreground)]">
          แนวโน้มรายรับ - รายจ่ายรายวัน
        </h2>
        <CashflowBarChart points={summary.chartPoints} />
      </section>

      <div className="animate-slide-up grid gap-4 sm:grid-cols-2">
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

      <section className="animate-slide-up flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[var(--color-primary)]">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              มูลค่าสต็อกคงเหลือ (ทุน) · {inventoryValuation.totalUnits.toLocaleString()} ตัว
            </p>
            <p className="tabular-nums text-base font-bold text-[var(--color-foreground)]">
              {formatBaht(inventoryValuation.totalCostValue)}
              <span className="ml-2 text-xs font-medium text-amber-700">
                · ค้างสต็อก &gt;30 วัน {deadStockCount} รายการ
              </span>
            </p>
          </div>
        </div>
        <Link
          href="/inventory"
          className="inline-flex min-h-9 items-center rounded-lg border border-[var(--color-border)] bg-slate-50 px-3 text-xs font-medium text-[var(--color-foreground)] hover:bg-slate-100"
        >
          ดูหน้าเช็คของ
        </Link>
      </section>
    </div>
  );
}
