import { requireRole } from "@/lib/auth/session";
import { getBangkokDateStr } from "@/lib/format";
import {
  calculateInventoryValuation,
  DEAD_STOCK_DAYS,
  getDaysAgoIso,
  getDeadStockIds,
} from "@/lib/inventory-metrics";
import { createClient } from "@/lib/supabase/server";
import { ReportsDashboard } from "@/components/reports/ReportsDashboard";
import type { Product, Sale, Transaction } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const supabase = await createClient();
  const today = getBangkokDateStr();
  const thirtyDaysAgoIso = getDaysAgoIso(DEAD_STOCK_DAYS);

  const [
    ,
    { data: transactions },
    { data: sales },
    { data: settingsData },
    { data: integrationsData },
    { data: productsData },
    { data: recentSalesMovements },
  ] = await Promise.all([
    requireRole("owner"),
    supabase
      .from("transactions")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(1000),
    supabase
      .from("sales")
      .select(
        "id, total, discount, payment_method, cash_amount, transfer_amount, created_at, sale_items(*)"
      )
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("store_settings").select("store_name").eq("id", 1).maybeSingle(),
    supabase
      .from("store_integrations")
      .select("line_channel_token, line_target_id")
      .eq("id", 1)
      .maybeSingle(),
    supabase
      .from("products")
      .select("id, default_price, cost_price, stock_qty, created_at")
      .eq("is_active", true),
    supabase
      .from("stock_movements")
      .select("product_id")
      .eq("type", "sale")
      .gte("created_at", thirtyDaysAgoIso),
  ]);

  const products = (productsData ?? []) as Product[];
  const soldIds = new Set(
    (recentSalesMovements ?? []).map((m) => m.product_id as string)
  );
  const inventoryValuation = calculateInventoryValuation(products);
  const deadStockCount = getDeadStockIds(products, soldIds).size;

  const lineConfigured = Boolean(
    integrationsData?.line_channel_token && integrationsData?.line_target_id
  );

  return (
    <ReportsDashboard
      transactions={(transactions ?? []) as Transaction[]}
      sales={(sales ?? []) as Sale[]}
      todayDate={today}
      storeName={settingsData?.store_name ?? "ร้านเสื้อผ้าของฉัน"}
      lineConfigured={lineConfigured}
      inventoryValuation={inventoryValuation}
      deadStockCount={deadStockCount}
    />
  );
}
