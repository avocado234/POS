import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { calculateGrossProfit } from "@/lib/daily-summary";
import {
  getBangkokDateStr,
  getBangkokMonthStartStr,
  shiftBangkokDate,
  toBangkokDayRange,
} from "@/lib/format";
import { ReportsDashboard } from "@/components/reports/ReportsDashboard";
import type {
  DailyClosing,
  Sale,
  SaleItem,
  Transaction,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; start?: string; end?: string }>;
}) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const today = getBangkokDateStr();

  const period =
    params.period === "today" ||
    params.period === "month" ||
    params.period === "all" ||
    params.period === "custom"
      ? params.period
      : "7d";

  const startDate =
    period === "all"
      ? "2020-01-01"
      : period === "today"
        ? today
        : period === "month"
          ? getBangkokMonthStartStr()
          : period === "custom" && params.start
            ? params.start
            : shiftBangkokDate(-6);

  const endDate =
    period === "today"
      ? today
      : period === "custom" && params.end
        ? params.end
        : today;

  const { startIso, endIso } = toBangkokDayRange(startDate, endDate);
  const { startIso: todayStartIso, endIso: todayEndIso } = toBangkokDayRange(
    today,
    today
  );

  const [
    ,
    { data: transactions },
    { data: sales },
    { data: todaySalesData },
    { data: todayTxData },
    { data: closingsData },
    { data: settingsData },
    { data: integrationsData },
  ] = await Promise.all([
    requireRole("owner"),
    supabase
      .from("transactions")
      .select("*")
      .gte("occurred_at", startIso)
      .lte("occurred_at", endIso)
      .order("occurred_at", { ascending: false }),
    supabase
      .from("sales")
      .select("id, sale_items(*)")
      .eq("status", "completed")
      .gte("created_at", startIso)
      .lte("created_at", endIso),
    supabase
      .from("sales")
      .select("*, sale_items(*)")
      .eq("status", "completed")
      .gte("created_at", todayStartIso)
      .lte("created_at", todayEndIso),
    supabase
      .from("transactions")
      .select("*")
      .gte("occurred_at", todayStartIso)
      .lte("occurred_at", todayEndIso),
    supabase
      .from("daily_closings")
      .select("*")
      .order("closing_date", { ascending: false })
      .limit(7),
    supabase.from("store_settings").select("store_name").eq("id", 1).maybeSingle(),
    supabase
      .from("store_integrations")
      .select("line_channel_token, line_target_id")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  const saleItems: SaleItem[] = [];
  for (const sale of sales ?? []) {
    const items = (sale as { sale_items?: SaleItem[] }).sale_items ?? [];
    saleItems.push(...items);
  }

  // Today summary for End-of-Day Close & LINE Daily Summary
  const todaySales = (todaySalesData ?? []) as Sale[];
  const todayTxs = (todayTxData ?? []) as Transaction[];
  let todayCashSales = 0;
  let todayTransferSales = 0;
  const todaySaleItems: SaleItem[] = [];

  for (const s of todaySales) {
    const total = Number(s.total);
    if (s.payment_method === "cash") todayCashSales += total;
    else todayTransferSales += total;
    if (s.sale_items) todaySaleItems.push(...s.sale_items);
  }

  let todayIncome = 0;
  let todayCashExpenses = 0;
  let todayTotalExpenses = 0;
  for (const tx of todayTxs) {
    const amt = Number(tx.amount);
    if (tx.type === "income") {
      todayIncome += amt;
    } else {
      todayTotalExpenses += amt;
      if (tx.payment_method === "cash") todayCashExpenses += amt;
    }
  }

  const todayProfit = calculateGrossProfit(todaySaleItems);
  const recentClosings = (closingsData ?? []) as DailyClosing[];
  const existingClosing =
    recentClosings.find((c) => c.closing_date === today) ?? null;
  const lineConfigured = Boolean(
    integrationsData?.line_channel_token && integrationsData?.line_target_id
  );

  return (
    <ReportsDashboard
      transactions={(transactions ?? []) as Transaction[]}
      saleItems={saleItems}
      salesCount={(sales ?? []).length}
      period={period}
      startDate={startDate}
      endDate={endDate}
      dailyCloseProps={{
        todayDate: today,
        storeName: settingsData?.store_name ?? "ร้านเสื้อผ้าของฉัน",
        todaySalesCount: todaySales.length,
        todayCashSales,
        todayTransferSales,
        todayCashExpenses,
        todayTotalExpenses,
        todayNetCashflow: todayIncome - todayTotalExpenses,
        todayGrossProfit: todayProfit.grossProfit,
        todayItemsSold: todayProfit.byProduct.map((p) => ({
          name: p.name,
          qty: p.qty,
          revenue: p.revenue,
        })),
        existingClosing,
        recentClosings,
        lineConfigured,
      }}
    />
  );
}
