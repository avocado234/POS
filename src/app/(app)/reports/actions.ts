"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import {
  calculateDailyCashSummary,
  calculateGrossProfit,
  formatDailyLineSummary,
} from "@/lib/daily-summary";
import { formatDateTH, getBangkokDateStr, toBangkokDayRange } from "@/lib/format";
import { pushLineMessage } from "@/lib/line";
import { createClient } from "@/lib/supabase/server";
import type { Sale, SaleItem, Transaction } from "@/types/database";

const dailyCloseSchema = z.object({
  closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  openingCash: z.number().min(0),
  actualCash: z.number().min(0),
  note: z.string().max(200).optional(),
  sendLine: z.boolean().default(false),
});

async function buildTodaySummaryPayload(closingDate: string) {
  const supabase = await createClient();
  const { startIso, endIso } = toBangkokDayRange(closingDate, closingDate);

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
  const allSaleItems: SaleItem[] = [];

  for (const s of completedSales) {
    const total = Number(s.total);
    if (s.payment_method === "cash") cashSales += total;
    else transferSales += total;
    if (s.sale_items) allSaleItems.push(...s.sale_items);
  }

  let totalIncome = 0;
  let totalExpenses = 0;
  let cashExpenses = 0;

  for (const tx of txs) {
    const amt = Number(tx.amount);
    if (tx.type === "income") {
      totalIncome += amt;
    } else {
      totalExpenses += amt;
      if (tx.payment_method === "cash") cashExpenses += amt;
    }
  }

  const profit = calculateGrossProfit(allSaleItems);

  return {
    supabase,
    storeName: settings?.store_name ?? "ร้านเสื้อผ้าของฉัน",
    lineToken: integrations?.line_channel_token ?? "",
    lineTargetId: integrations?.line_target_id ?? "",
    salesCount: completedSales.length,
    cashSales,
    transferSales,
    totalSales: cashSales + transferSales,
    cashExpenses,
    totalExpenses,
    netCashflow: totalIncome - totalExpenses,
    profit,
  };
}

export async function saveDailyClosingAction(
  input: z.infer<typeof dailyCloseSchema>
): Promise<{ ok: boolean; error?: string; lineSent?: boolean }> {
  const owner = await requireRole("owner");

  const parsed = dailyCloseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลปิดยอดไม่ถูกต้อง",
    };
  }

  const summary = await buildTodaySummaryPayload(parsed.data.closingDate);
  const cash = calculateDailyCashSummary({
    openingCash: parsed.data.openingCash,
    cashSales: summary.cashSales,
    cashExpenses: summary.cashExpenses,
    actualCash: parsed.data.actualCash,
  });

  let lineSent = false;
  if (parsed.data.sendLine) {
    const text = formatDailyLineSummary({
      storeName: summary.storeName,
      dateLabel: formatDateTH(`${parsed.data.closingDate}T12:00:00+07:00`),
      salesCount: summary.salesCount,
      totalSales: summary.totalSales,
      cashSales: summary.cashSales,
      transferSales: summary.transferSales,
      totalExpenses: summary.totalExpenses,
      netCashflow: summary.netCashflow,
      grossProfit: summary.profit.grossProfit,
      itemsSold: summary.profit.byProduct.map((p) => ({
        name: p.name,
        qty: p.qty,
        revenue: p.revenue,
      })),
      closing: {
        expectedCash: cash.expectedCash,
        actualCash: parsed.data.actualCash,
        diff: cash.diff,
      },
    });

    const lineRes = await pushLineMessage(
      summary.lineToken,
      summary.lineTargetId,
      text
    );
    if (!lineRes.ok) {
      return { ok: false, error: lineRes.error };
    }
    lineSent = true;
  }

  const { error } = await summary.supabase.from("daily_closings").upsert(
    {
      closing_date: parsed.data.closingDate,
      opening_cash: parsed.data.openingCash,
      cash_sales: summary.cashSales,
      transfer_sales: summary.transferSales,
      cash_expenses: summary.cashExpenses,
      expected_cash: cash.expectedCash,
      actual_cash: parsed.data.actualCash,
      cash_diff: cash.diff,
      note: parsed.data.note?.trim() || null,
      line_sent: lineSent,
      closed_by: owner.id,
    },
    { onConflict: "closing_date" }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/reports");
  return { ok: true, lineSent };
}

export async function sendTodayLineSummaryAction(): Promise<{
  ok: boolean;
  error?: string;
}> {
  await requireRole("owner");
  const today = getBangkokDateStr();
  const summary = await buildTodaySummaryPayload(today);

  const text = formatDailyLineSummary({
    storeName: summary.storeName,
    dateLabel: formatDateTH(`${today}T12:00:00+07:00`),
    salesCount: summary.salesCount,
    totalSales: summary.totalSales,
    cashSales: summary.cashSales,
    transferSales: summary.transferSales,
    totalExpenses: summary.totalExpenses,
    netCashflow: summary.netCashflow,
    grossProfit: summary.profit.grossProfit,
    itemsSold: summary.profit.byProduct.map((p) => ({
      name: p.name,
      qty: p.qty,
      revenue: p.revenue,
    })),
  });

  return pushLineMessage(summary.lineToken, summary.lineTargetId, text);
}
