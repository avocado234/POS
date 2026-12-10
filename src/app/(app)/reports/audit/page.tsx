import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AuditLogView } from "@/components/reports/AuditLogView";
import type { AuditLog } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AuditLogPage() {
  const [, supabase] = await Promise.all([
    requireRole("owner"),
    createClient(),
  ]);

  const { data: logs } = await supabase
    .from("audit_logs")
    .select(
      "id, actor_id, actor_name, actor_role, action, summary, metadata, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(300);

  return <AuditLogView logs={(logs ?? []) as AuditLog[]} />;
}
