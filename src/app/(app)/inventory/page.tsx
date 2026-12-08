import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { InventoryManager } from "@/components/inventory/InventoryManager";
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
            "id, name, default_price, cost_price, stock_qty, low_stock_threshold, image_url, color_tag, is_active, created_at, updated_at"
          )
          .eq("is_active", true)
          .order("name", { ascending: true })
      : supabase
          .from("products")
          .select(
            "id, name, default_price, stock_qty, low_stock_threshold, image_url, color_tag, is_active, created_at, updated_at"
          )
          .eq("is_active", true)
          .order("name", { ascending: true });

  const [{ data: products }, { data: movements }] = await Promise.all([
    productsQuery,
    supabase
      .from("stock_movements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  return (
    <InventoryManager
      products={(products ?? []) as Product[]}
      movements={(movements ?? []) as StockMovement[]}
      role={profile.role}
    />
  );
}
