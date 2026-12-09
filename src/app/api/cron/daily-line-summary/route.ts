import { NextResponse } from "next/server";
import {
  calculateGrossProfit,
  formatDailyLineSummary,
} from "@/lib/daily-summary";
import { pushLineMessage } from "@/lib/line";
import {
  getOvernightShiftWindow,
  getSalePaymentBreakdown,
} from "@/lib/shift-window";
import { hasServiceRoleKey } from "@/lib/supabase/env";
import { createAdminClient } from "@/lib/supabase/server";
import type { Sale, SaleItem, Transaction } from "@/types/database";

export const dynamic = "force-dynamic";

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (!hasServiceRoleKey()) {
    return NextResponse.json(
      { ok: false, error: "Missing SUPABASE_SERVICE_ROLE_KEY" },
      { status: 500 }
    );
  }

  const admin = createAdminClient();
  const [{ data: integrations }, { data: settings }] = await Promise.all([
    admin
      .from("store_integrations")
      .select(
        "line_channel_token, line_target_id, auto_line_summary_enabled, last_auto_summary_at"
      )
      .eq("id", 1)
      .maybeSingle(),
    admin.from("store_settings").select("store_name").eq("id", 1).maybeSingle(),
  ]);

  if (!integrations?.auto_line_summary_enabled) {
    return NextResponse.json({ ok: true, skipped: "disabled" });
  }

  const token = integrations.line_channel_token?.trim();
  const targetId = integrations.line_target_id?.trim();
  if (!token || !targetId) {
    return NextResponse.json({ ok: true, skipped: "not_configured" });
  }

  if (integrations.last_auto_summary_at) {
    const lastMs = Date.parse(integrations.last_auto_summary_at);
    if (Number.isFinite(lastMs) && Date.now() - lastMs < TWELVE_HOURS_MS) {
      return NextResponse.json({ ok: true, skipped: "already_sent" });
    }
  }

  const now = new Date();
  const { startIso, endIso, label } = getOvernightShiftWindow(now);

  const [{ data: salesData }, { data: txData }] = await Promise.all([
    admin
      .from("sales")
      .select("*, sale_items(*)")
      .eq("status", "completed")
      .gte("created_at", startIso)
      .lte("created_at", endIso),
    admin
      .from("transactions")
      .select("*")
      .gte("occurred_at", startIso)
      .lte("occurred_at", endIso),
  ]);

  const completedSales = (salesData ?? []) as Sale[];
  if (completedSales.length === 0) {
    return NextResponse.json({ ok: true, skipped: "no_sales" });
  }

  let cashSales = 0;
  let transferSales = 0;
  let totalDiscount = 0;
  const allItems: SaleItem[] = [];

  for (const s of completedSales) {
    const breakdown = getSalePaymentBreakdown(s);
    cashSales += breakdown.cash;
    transferSales += breakdown.transfer;
    totalDiscount += Number(s.discount || 0);
    if (s.sale_items) allItems.push(...s.sale_items);
  }

  let totalIncome = 0;
  let totalExpenses = 0;
  for (const tx of (txData ?? []) as Transaction[]) {
    const amt = Number(tx.amount);
    if (tx.type === "income") totalIncome += amt;
    else totalExpenses += amt;
  }

  const profit = calculateGrossProfit(allItems, totalDiscount);
  const text = formatDailyLineSummary({
    storeName: settings?.store_name ?? "ร้านเสื้อผ้าของฉัน",
    dateLabel: label,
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

  const sent = await pushLineMessage(token, targetId, text);
  if (!sent.ok) {
    return NextResponse.json(
      { ok: false, error: sent.error ?? "LINE push failed" },
      { status: 502 }
    );
  }

  await admin
    .from("store_integrations")
    .update({ last_auto_summary_at: now.toISOString() })
    .eq("id", 1);

  return NextResponse.json({
    ok: true,
    salesCount: completedSales.length,
  });
}
