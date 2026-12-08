import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getBangkokDateStr, toBangkokDayRange } from "@/lib/format";
import { PosWorkspace } from "@/components/pos/PosWorkspace";
import type { Product, Sale } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function PosPage() {
  const [profile, supabase] = await Promise.all([
    requireRole("any"),
    createClient(),
  ]);

  const todayStr = getBangkokDateStr();
  const { startIso, endIso } = toBangkokDayRange(todayStr, todayStr);

  const [{ data: products }, { data: settings }, { data: todaySales }] =
    await Promise.all([
      supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase
        .from("store_settings")
        .select("promptpay_id, promptpay_name")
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
      role={profile.role}
    />
  );
}
