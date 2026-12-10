import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getBangkokDateStr, toBangkokDayRange } from "@/lib/format";
import { PosWorkspace } from "@/components/pos/PosWorkspace";
import type { Product, Sale } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function PosPage() {
  const supabase = await createClient();
  const todayStr = getBangkokDateStr();
  const { startIso, endIso } = toBangkokDayRange(todayStr, todayStr);

  const [profile, { data: products }, { data: settings }, { data: todaySales }] =
    await Promise.all([
      requireRole("any"),
      supabase
        .from("products")
        .select(
          "id, name, default_price, stock_qty, low_stock_threshold, image_url, color_tag, is_active, created_at, updated_at, product_variants(id, product_id, label, stock_qty, low_stock_threshold, price_override, sort_order, is_active, created_at, updated_at)"
        )
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase
        .from("store_settings")
        .select("promptpay_id, promptpay_name, bank_qr_url")
        .eq("id", 1)
        .maybeSingle(),
      supabase
        .from("sales")
        .select("*, sale_items(*)")
        .gte("created_at", startIso)
        .lte("created_at", endIso)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  return (
    <PosWorkspace
      products={(products ?? []) as Product[]}
      todaySales={(todaySales ?? []) as Sale[]}
      promptpayId={settings?.promptpay_id ?? null}
      promptpayName={settings?.promptpay_name ?? null}
      bankQrUrl={settings?.bank_qr_url ?? null}
      role={profile.role}
    />
  );
}
