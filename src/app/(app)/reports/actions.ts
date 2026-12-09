"use server";

import { requireRole } from "@/lib/auth/session";
import {
  calculateGrossProfit,
  formatDailyLineSummary,
} from "@/lib/daily-summary";
import { formatDateTH, getBangkokDateStr, toBangkokDayRange } from "@/lib/format";
import { pushLineMessage } from "@/lib/line";
import { getSalePaymentBreakdown } from "@/lib/shift-window";
import { createClient } from "@/lib/supabase/server";
import type { Sale, SaleItem, Transaction } from "@/types/database";

export async function sendTodayLineSummaryAction(): Promise<{
  ok: boolean;
  error?: string;
}> {
  await requireRole("owner");
  const today = getBangkokDateStr();
  const { startIso, endIso } = toBangkokDayRange(today, today);
  const supabase = await createClient();

  const [
    { data: settings },
    { data: integrations },
    { data: sales },
    { data: transactions },
  ] = await Promise.all([
    supabase.from("store_settings").select("store_name").eq("id", 1).maybeSingle(),
    supabase
      .from("store_integrations")
      .select("line_channel_token, line_target_id")
      .eq("id", 1)
      .maybeSingle(),
    supabase
      .from("sales")
      .select("*, sale_items(*)")
      .eq("status", "completed")
      .gte("created_at", startIso)
      .lte("created_at", endIso),
    supabase
      .from("transactions")
      .select("*")
      .gte("occurred_at", startIso)
      .lte("occurred_at", endIso),
  ]);

  const completedSales = (sales ?? []) as Sale[];
  const txs = (transactions ?? []) as Transaction[];

  let cashSales = 0;
  let transferSales = 0;
  let totalDiscount = 0;
  const allSaleItems: SaleItem[] = [];

  for (const s of completedSales) {
    const breakdown = getSalePaymentBreakdown(s);
    totalDiscount += Number(s.discount || 0);
    cashSales += breakdown.cash;
    transferSales += breakdown.transfer;
    if (s.sale_items) allSaleItems.push(...s.sale_items);
  }

  let totalIncome = 0;
  let totalExpenses = 0;
  for (const tx of txs) {
    const amt = Number(tx.amount);
    if (tx.type === "income") totalIncome += amt;
    else totalExpenses += amt;
  }

  const profit = calculateGrossProfit(allSaleItems, totalDiscount);
  const text = formatDailyLineSummary({
    storeName: settings?.store_name ?? "ร้านเสื้อผ้าของฉัน",
    dateLabel: formatDateTH(`${today}T12:00:00+07:00`),
    salesCount: completedSales.length,
    totalSales: cashSales + transferSales,
    cashSales,
    transferSales,
    totalExpenses,
    netCashflow: totalIncome - totalExpenses,
    grossProfit: profit.grossProfit,
    itemsSold: profit.byProduct.map((p) => ({
      name: p.name,
      qty: p.qty,
      revenue: p.revenue,
    })),
  });

  return pushLineMessage(
    integrations?.line_channel_token ?? "",
    integrations?.line_target_id ?? "",
    text
  );
}
