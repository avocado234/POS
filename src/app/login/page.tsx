import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/BrandLogo";
import { getCurrentProfile } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import {
  hasServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/supabase/env";
import { LoginForm } from "@/components/auth/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const configured = isSupabaseConfigured();

  if (configured) {
    const profile = await getCurrentProfile();
    if (profile) {
      redirect("/pos");
    }
  }

  let needsInitialSetup = false;
  if (configured && hasServiceRoleKey()) {
    try {
      const admin = createAdminClient();
      const { count } = await admin
        .from("profiles")
        .select("id", { count: "exact", head: true });
      needsInitialSetup = (count ?? 0) === 0;
    } catch {
      needsInitialSetup = false;
    }
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#111111] text-[#FAF7F2] shadow-sm">
            <BrandMark className="h-9 w-9" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">
            the prow
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            ระบบขายหน้าร้าน เช็คสต็อก และรายรับ-รายจ่ายร้านเสื้อผ้า
          </p>
        </div>

        {!configured ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
            <div className="mb-2 flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>ยังไม่ได้เชื่อมต่อ Supabase</span>
            </div>
            <ol className="list-inside list-decimal space-y-1.5 text-amber-900">
              <li>
                รันสคริปต์ <code className="rounded bg-amber-100 px-1">supabase/schema.sql</code> ใน
                Supabase SQL Editor
              </li>
              <li>
                คัดลอก <code className="rounded bg-amber-100 px-1">.env.example</code> เป็น{" "}
                <code className="rounded bg-amber-100 px-1">.env.local</code> แล้วใส่ URL และ Keys
              </li>
              <li>รีสตาร์ทเซิร์ฟเวอร์แล้วรีเฟรชหน้านี้อีกครั้ง</li>
            </ol>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-5">
            {needsInitialSetup ? (
              <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-950">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-800">
                  <Sparkles className="h-4 w-4" />
                  <span>เริ่มต้นใช้งานครั้งแรก</span>
                </div>
                <p className="mb-3 text-xs text-emerald-900">
                  ยังไม่มีบัญชีเจ้าของร้านในระบบ กรุณาสร้างบัญชีเจ้าของร้านก่อนเข้าใช้งาน
                </p>
                <Link
                  href="/setup"
                  className="inline-flex min-h-10 w-full items-center justify-center rounded-lg bg-[var(--color-accent)] px-3 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
                >
                  ตั้งค่าบัญชีเจ้าของร้านครั้งแรก
                </Link>
              </div>
            ) : null}

            <LoginForm />
          </div>
        )}
      </div>
    </main>
  );
}
