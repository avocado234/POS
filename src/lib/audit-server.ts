import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditAction, Profile } from "@/types/database";

export async function writeServerAuditLog(
  supabase: SupabaseClient,
  actor: Pick<Profile, "id" | "display_name" | "role">,
  action: AuditAction,
  summary: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  try {
    await supabase.from("audit_logs").insert({
      actor_id: actor.id,
      actor_name: actor.display_name,
      actor_role: actor.role,
      action,
      summary,
      metadata,
    });
  } catch {
    // Best-effort audit logging should not block primary action
  }
}
