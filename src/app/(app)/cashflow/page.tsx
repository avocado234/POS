import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  getBangkokDateStr,
  getBangkokMonthStartStr,
  toBangkokDayRange,
} from "@/lib/format";
import { CashflowLedger } from "@/components/cashflow/CashflowLedger";
import type { Transaction } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function CashflowPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; start?: string; end?: string }>;
}) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const today = getBangkokDateStr();

  const period =
    params.period === "today" || params.period === "custom"
      ? params.period
      : "month";

  const startDate =
    period === "today"
      ? today
      : period === "custom" && params.start
        ? params.start
        : getBangkokMonthStartStr();

  const endDate =
    period === "today"
      ? today
      : period === "custom" && params.end
        ? params.end
        : today;

  const { startIso, endIso } = toBangkokDayRange(startDate, endDate);

  const [, { data: transactions }] = await Promise.all([
    requireRole("owner"),
    supabase
      .from("transactions")
      .select("*")
      .gte("occurred_at", startIso)
      .lte("occurred_at", endIso)
      .order("occurred_at", { ascending: false })
      .limit(300),
  ]);

  return (
    <CashflowLedger
      transactions={(transactions ?? []) as Transaction[]}
      period={period}
      startDate={startDate}
      endDate={endDate}
    />
  );
}
