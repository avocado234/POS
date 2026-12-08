import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { SettingsView } from "@/components/settings/SettingsView";
import type { Profile, StoreIntegrations, StoreSettings } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [profile, supabase] = await Promise.all([
    requireRole("any"),
    createClient(),
  ]);

  let storeSettings: StoreSettings | null = null;
  let storeIntegrations: StoreIntegrations | null = null;
  let accounts: Profile[] = [];

  if (profile.role === "owner") {
    const [{ data: settingsData }, { data: integrationsData }, { data: profilesData }] =
      await Promise.all([
        supabase.from("store_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("store_integrations").select("*").eq("id", 1).maybeSingle(),
        supabase
          .from("profiles")
          .select("*")
          .order("created_at", { ascending: true }),
      ]);

    storeSettings = (settingsData as StoreSettings | null) ?? null;
    storeIntegrations = (integrationsData as StoreIntegrations | null) ?? null;
    accounts = (profilesData as Profile[]) ?? [];
  }

  return (
    <SettingsView
      profile={profile}
      storeSettings={storeSettings}
      storeIntegrations={storeIntegrations}
      accounts={accounts}
    />
  );
}
