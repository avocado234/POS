"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShoppingBag,
  PackageCheck,
  Wallet,
  BarChart3,
  Settings,
} from "lucide-react";
import { BrandMark } from "@/components/BrandLogo";
import type { Profile } from "@/types/database";

interface AppShellProps {
  profile: Profile;
  storeName: string;
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: "pos" | "inventory" | "cashflow" | "reports" | "settings";
}

function renderNavIcon(icon: NavItem["icon"], active: boolean) {
  const cls = active ? "h-5 w-5 stroke-[2.2]" : "h-5 w-5 stroke-[1.8]";
  switch (icon) {
    case "pos":
      return <ShoppingBag className={cls} aria-hidden="true" />;
    case "inventory":
      return <PackageCheck className={cls} aria-hidden="true" />;
    case "cashflow":
      return <Wallet className={cls} aria-hidden="true" />;
    case "reports":
      return <BarChart3 className={cls} aria-hidden="true" />;
    case "settings":
      return <Settings className={cls} aria-hidden="true" />;
  }
}

export function AppShell({ profile, storeName, children }: AppShellProps) {
  const pathname = usePathname();

  const navItems: NavItem[] =
    profile.role === "owner"
      ? [
          { href: "/pos", label: "ขาย", icon: "pos" },
          { href: "/inventory", label: "เช็คของ", icon: "inventory" },
          { href: "/cashflow", label: "รายรับ-จ่าย", icon: "cashflow" },
          { href: "/reports", label: "สรุป", icon: "reports" },
          { href: "/settings", label: "ตั้งค่า", icon: "settings" },
        ]
      : [
          { href: "/pos", label: "ขาย", icon: "pos" },
          { href: "/inventory", label: "เช็คของ", icon: "inventory" },
          { href: "/settings", label: "บัญชี", icon: "settings" },
        ];

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-background)]">
      <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-13 max-w-4xl items-center justify-between px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#111111] text-[#FAF7F2]">
              <BrandMark className="h-5 w-5" />
            </div>
            <span className="truncate text-sm font-semibold text-[var(--color-foreground)]">
              {storeName}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-xs text-[var(--color-muted-foreground)] sm:inline">
              {profile.display_name}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                profile.role === "owner"
                  ? "bg-slate-900 text-white"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
              }`}
            >
              {profile.role === "owner" ? "เจ้าของร้าน" : "พนักงานขาย"}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-24 pt-4">
        {children}
      </main>

      <nav
        aria-label="เมนูหลัก"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-border)] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm"
      >
        <div className="mx-auto flex max-w-4xl items-stretch justify-around">
          {navItems.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium transition-all duration-150 active:scale-95 ${
                  active
                    ? "text-[var(--color-primary)]"
                    : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                }`}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="animate-badge-pop absolute top-0 h-0.5 w-7 rounded-full bg-[var(--color-primary)]"
                  />
                ) : null}
                {renderNavIcon(item.icon, active)}
                <span className={active ? "font-semibold" : ""}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
