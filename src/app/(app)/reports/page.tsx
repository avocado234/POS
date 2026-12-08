import { requireRole } from "@/lib/auth/session";
import { getBangkokDateStr } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ReportsDashboard } from "@/components/reports/ReportsDashboard";
import type { Sale, Transaction } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const supabase = await createClient();
  const today = getBangkokDateStr();

  const [
    ,
    { data: transactions },
    { data: sales },
    { data: settingsData },
    { data: integrationsData },
  ] = await Promise.all([
    requireRole("owner"),
    supabase
      .from("transactions")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(1000),
    supabase
      .from("sales")
      .select("id, total, discount, payment_method, created_at, sale_items(*)")
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("store_settings").select("store_name").eq("id", 1).maybeSingle(),
    supabase
      .from("store_integrations")
      .select("line_channel_token, line_target_id")
      .eq("id", 1)
      .maybeSingle(),
  ]);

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
    />
  );
}
