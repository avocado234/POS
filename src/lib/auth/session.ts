import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { Profile, UserRole } from "@/types/database";

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (!userId) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name, role, is_active, created_at")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return null;
  }

  return profile as Profile;
});

export async function requireRole(
  requiredRole: UserRole | "any" = "any"
): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/login");
  }
  if (requiredRole !== "any" && profile.role !== requiredRole) {
    redirect("/pos");
  }
  return profile;
}
