import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  getBangkokDateStr,
  getBangkokMonthStartStr,
  shiftBangkokDate,
  toBangkokDayRange,
} from "@/lib/format";
import { ReportsDashboard } from "@/components/reports/ReportsDashboard";
import type { SaleItem, Transaction } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; start?: string; end?: string }>;
}) {
  await requireRole("owner");
  const params = await searchParams;
  const today = getBangkokDateStr();

  const period =
    params.period === "today" ||
    params.period === "month" ||
    params.period === "custom"
      ? params.period
      : "7d";

  const startDate =
    period === "today"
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
  const supabase = await createClient();

  const [{ data: transactions }, { data: sales }] = await Promise.all([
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
  ]);

  const saleItems: SaleItem[] = [];
  for (const sale of sales ?? []) {
    const items = (sale as { sale_items?: SaleItem[] }).sale_items ?? [];
    saleItems.push(...items);
  }

  return (
    <ReportsDashboard
      transactions={(transactions ?? []) as Transaction[]}
      saleItems={saleItems}
      salesCount={(sales ?? []).length}
      period={period}
      startDate={startDate}
      endDate={endDate}
    />
  );
}
