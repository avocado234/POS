import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { InventoryManager } from "@/components/inventory/InventoryManager";
import { DEAD_STOCK_DAYS, getDaysAgoIso } from "@/lib/inventory-metrics";
import type { Product, StockMovement } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const [profile, supabase] = await Promise.all([
    requireRole("any"),
    createClient(),
  ]);

  const productsQuery =
    profile.role === "owner"
      ? supabase
          .from("products")
          .select(
            "id, name, default_price, cost_price, stock_qty, low_stock_threshold, image_url, color_tag, is_active, created_at, updated_at, product_variants(id, product_id, label, stock_qty, low_stock_threshold, price_override, cost_override, sort_order, is_active, created_at, updated_at)"
          )
          .eq("is_active", true)
          .order("name", { ascending: true })
      : supabase
          .from("products")
          .select(
            "id, name, default_price, stock_qty, low_stock_threshold, image_url, color_tag, is_active, created_at, updated_at, product_variants(id, product_id, label, stock_qty, low_stock_threshold, price_override, sort_order, is_active, created_at, updated_at)"
          )
          .eq("is_active", true)
          .order("name", { ascending: true });

  const thirtyDaysAgoIso = getDaysAgoIso(DEAD_STOCK_DAYS);

  const [{ data: products }, { data: movements }, { data: recentSalesMovements }] =
    await Promise.all([
      productsQuery,
      supabase
        .from("stock_movements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("stock_movements")
        .select("product_id")
        .eq("type", "sale")
        .gte("created_at", thirtyDaysAgoIso),
    ]);

  const soldProductIdsLast30d = Array.from(
    new Set((recentSalesMovements ?? []).map((m) => m.product_id as string))
  );

  return (
    <InventoryManager
      products={(products ?? []) as Product[]}
      movements={(movements ?? []) as StockMovement[]}
      soldProductIdsLast30d={soldProductIdsLast30d}
      role={profile.role}
    />
  );
}
