import { AppShell } from "@/components/AppShell";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [profile, supabase] = await Promise.all([
    requireRole("any"),
    createClient(),
  ]);

  const { data: settings } = await supabase
    .from("store_settings")
    .select("store_name")
    .eq("id", 1)
    .maybeSingle();

  return (
    <AppShell
      profile={profile}
      storeName={settings?.store_name ?? "ร้านเสื้อผ้าของฉัน"}
    >
      {children}
    </AppShell>
  );
}
