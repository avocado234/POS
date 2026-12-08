import { formatBaht, getBangkokDateStr } from "@/lib/format";
import type { SaleItem, Transaction } from "@/types/database";

export interface DailyCashInput {
  openingCash: number;
  cashSales: number;
  cashExpenses: number;
  actualCash: number;
}

export interface DailyCashResult {
  expectedCash: number;
  diff: number;
  status: "exact" | "over" | "short";
}

export function calculateDailyCashSummary(
  input: DailyCashInput
): DailyCashResult {
  const expectedCash =
    Number(input.openingCash || 0) +
    Number(input.cashSales || 0) -
    Number(input.cashExpenses || 0);
  const diff = Number(input.actualCash || 0) - expectedCash;

  let status: DailyCashResult["status"] = "exact";
  if (diff > 0.009) status = "over";
  else if (diff < -0.009) status = "short";

  return { expectedCash, diff, status };
}

export interface ProductProfitRow {
  name: string;
  qty: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface GrossProfitSummary {
  totalRevenue: number;
  totalDiscount: number;
  totalCost: number;
  grossProfit: number;
  marginPct: number;
  byProduct: ProductProfitRow[];
}

export function calculateGrossProfit(
  saleItems: SaleItem[],
  totalDiscount = 0
): GrossProfitSummary {
  let grossRevenue = 0;
  let totalCost = 0;
  const map = new Map<string, ProductProfitRow>();

  for (const item of saleItems) {
    const qty = Number(item.qty || 0);
    const revenue = Number(item.line_total || 0);
    const cost = qty * Number(item.unit_cost ?? 0);

    grossRevenue += revenue;
    totalCost += cost;

    const existing = map.get(item.product_name) ?? {
      name: item.product_name,
      qty: 0,
      revenue: 0,
      cost: 0,
      profit: 0,
    };

    existing.qty += qty;
    existing.revenue += revenue;
    existing.cost += cost;
    existing.profit = existing.revenue - existing.cost;
    map.set(item.product_name, existing);
  }

  const safeDiscount = Math.min(
    Math.max(Number(totalDiscount) || 0, 0),
    grossRevenue
  );
  const totalRevenue = grossRevenue - safeDiscount;
  const grossProfit = totalRevenue - totalCost;
  const marginPct =
    totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 100) : 0;

  const byProduct = Array.from(map.values()).sort(
    (a, b) => b.qty - a.qty || b.profit - a.profit
  );

  return {
    totalRevenue,
    totalDiscount: safeDiscount,
    totalCost,
    grossProfit,
    marginPct,
    byProduct,
  };
}

export interface DailyLineSummaryInput {
  storeName: string;
  dateLabel: string;
  salesCount: number;
  totalSales: number;
  cashSales: number;
  transferSales: number;
  totalExpenses: number;
  netCashflow: number;
  grossProfit: number;
  itemsSold: Array<{ name: string; qty: number; revenue: number }>;
  closing?: {
    expectedCash: number;
    actualCash: number;
    diff: number;
  } | null;
}

export function formatDailyLineSummary(input: DailyLineSummaryInput): string {
  const lines: string[] = [
    `สรุปยอดขายประจำวัน — ${input.storeName}`,
    `วันที่: ${input.dateLabel}`,
    `จำนวนบิล: ${input.salesCount} บิล`,
    `ยอดขายรวม: ${formatBaht(input.totalSales, true)}`,
    `- เงินสด: ${formatBaht(input.cashSales, true)}`,
    `- โอน/QR: ${formatBaht(input.transferSales, true)}`,
    `รายจ่ายวันนี้: ${formatBaht(input.totalExpenses, true)}`,
    `คงเหลือสุทธิ: ${formatBaht(input.netCashflow, true)}`,
    `กำไรขั้นต้น (หักต้นทุนสินค้า): ${formatBaht(input.grossProfit, true)}`,
  ];

  if (input.itemsSold.length > 0) {
    lines.push("", "รายการที่ขายได้:");
    for (const item of input.itemsSold.slice(0, 15)) {
      lines.push(
        `• ${item.name} ×${item.qty} (${formatBaht(item.revenue)})`
      );
    }
    if (input.itemsSold.length > 15) {
      lines.push(`...และอีก ${input.itemsSold.length - 15} รายการ`);
    }
  }

  if (input.closing) {
    const diffLabel =
      Math.abs(input.closing.diff) < 0.01
        ? "ตรงพอดี"
        : input.closing.diff > 0
          ? `เกิน +${formatBaht(input.closing.diff, true)}`
          : `ขาด ${formatBaht(input.closing.diff, true)}`;

    lines.push(
      "",
      "เช็คเงินสดในลิ้นชัก:",
      `• ควรมี: ${formatBaht(input.closing.expectedCash, true)}`,
      `• นับได้จริง: ${formatBaht(input.closing.actualCash, true)} (${diffLabel})`
    );
  }

  return lines.join("\n");
}

export interface CashflowPeriodSummary {
  income: number;
  expense: number;
  net: number;
  chartPoints: Array<{
    date: string;
    label: string;
    income: number;
    expense: number;
  }>;
  categories: Array<{
    category: string;
    amount: number;
    pct: number;
  }>;
}

function enumerateDateRange(startDate: string, endDate: string, maxDays = 14): string[] {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return [];
  }
  const dayMs = 24 * 60 * 60 * 1000;
  const totalDays = Math.floor((endMs - startMs) / dayMs) + 1;
  if (totalDays > maxDays) {
    return [];
  }
  const dates: string[] = [];
  for (let i = 0; i < totalDays; i++) {
    dates.push(new Date(startMs + i * dayMs).toISOString().slice(0, 10));
  }
  return dates;
}

export function summarizeCashflowPeriod(
  transactions: Transaction[],
  startDate?: string,
  endDate?: string
): CashflowPeriodSummary {
  let income = 0;
  let expense = 0;
  const expenseByCategory = new Map<string, number>();
  const dailyMap = new Map<string, { income: number; expense: number }>();

  if (startDate && endDate) {
    for (const dayKey of enumerateDateRange(startDate, endDate)) {
      dailyMap.set(dayKey, { income: 0, expense: 0 });
    }
  }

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

  const chartPoints = Array.from(dailyMap.entries())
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
}
