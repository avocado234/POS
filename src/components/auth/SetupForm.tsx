"use client";

import { useActionState } from "react";
import { Store, UserCheck } from "lucide-react";
import { setupOwnerAction, type SetupActionState } from "@/app/setup/actions";

const initialState: SetupActionState = { error: null };

export function SetupForm() {
  const [state, formAction, isPending] = useActionState(
    setupOwnerAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label
          htmlFor="storeName"
          className="mb-1 block text-sm font-medium text-[var(--color-foreground)]"
        >
          ชื่อร้านเสื้อผ้า
        </label>
        <div className="relative">
          <Store
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
            aria-hidden="true"
          />
          <input
            id="storeName"
            name="storeName"
            type="text"
            required
            defaultValue="ร้านเสื้อผ้าของฉัน"
            className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white pl-10 pr-3 text-base focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="promptpayId"
          className="mb-1 block text-sm font-medium text-[var(--color-foreground)]"
        >
          เบอร์พร้อมเพย์ / เลข 13 หลัก (ไม่บังคับ ใส่ภายหลังได้)
        </label>
        <input
          id="promptpayId"
          name="promptpayId"
          type="tel"
          inputMode="numeric"
          placeholder="เช่น 0812345678"
          className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-base focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
        />
      </div>

      <hr className="border-[var(--color-border)]" />

      <div>
        <label
          htmlFor="displayName"
          className="mb-1 block text-sm font-medium text-[var(--color-foreground)]"
        >
          ชื่อเจ้าของร้าน
        </label>
        <input
          id="displayName"
          name="displayName"
          type="text"
          required
          placeholder="เช่น พี่เมย์ (เจ้าของร้าน)"
          className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-base focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
        />
      </div>

      <div>
        <label
          htmlFor="username"
          className="mb-1 block text-sm font-medium text-[var(--color-foreground)]"
        >
          ชื่อผู้ใช้สำหรับล็อกอิน (ภาษาอังกฤษ)
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoCapitalize="none"
          required
          placeholder="เช่น owner"
          className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-base focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-1 block text-sm font-medium text-[var(--color-foreground)]"
        >
          รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)
        </label>
        <input
          id="password"
          name="password"
          type="password"
          minLength={6}
          required
          placeholder="••••••••"
          className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-base focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
        />
      </div>

      {state.error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-[var(--color-destructive)]"
        >
          {state.error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={isPending}
        className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <UserCheck className="h-4 w-4" aria-hidden="true" />
        <span>
          {isPending ? "กำลังสร้างบัญชี..." : "สร้างบัญชีเจ้าของร้านและเริ่มใช้งาน"}
        </span>
      </button>
    </form>
  );
}
