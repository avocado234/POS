import Link from "next/link";
import { redirect } from "next/navigation";
import { Shirt } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/server";
import { hasServiceRoleKey, isSupabaseConfigured } from "@/lib/supabase/env";
import { SetupForm } from "@/components/auth/SetupForm";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
    redirect("/login");
  }

  const admin = createAdminClient();
  const { count } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true });

  if ((count ?? 0) > 0) {
    redirect("/login");
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm space-y-5">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-white">
            <Shirt className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-[var(--color-foreground)]">
            ตั้งค่าร้านค้าครั้งแรก
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            สร้างบัญชีเจ้าของร้าน (สามารถเพิ่มพนักงานได้ในหน้าตั้งค่าภายหลัง)
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-5">
          <SetupForm />
        </div>

        <p className="text-center text-xs text-[var(--color-muted-foreground)]">
          มีบัญชีอยู่แล้ว?{" "}
          <Link href="/login" className="font-medium text-[var(--color-primary)] underline">
            กลับไปหน้าเข้าสู่ระบบ
          </Link>
        </p>
      </div>
    </main>
  );
}
