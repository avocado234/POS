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

  const [{ data: products }, { data: movements }] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true }),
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
