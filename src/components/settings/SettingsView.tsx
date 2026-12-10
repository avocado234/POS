"use client";

import { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  LogOut,
  Store,
  UserPlus,
  KeyRound,
  Check,
  Shield,
  UserCheck,
  UserX,
  Upload,
  MessageSquareText,
  Send,
  ChevronDown,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTimeTH } from "@/lib/format";

const PromptPayQr = dynamic(() =>
  import("@/components/PromptPayQr").then((m) => m.PromptPayQr)
);
import {
  createUserAccountAction,
  resetUserPasswordAction,
  signOutAction,
  testLineMessageAction,
  toggleUserActiveAction,
  updateLineSettingsAction,
  updateStoreSettingsAction,
} from "@/app/(app)/settings/actions";
import type {
  Profile,
  StoreIntegrations,
  StoreSettings,
  UserRole,
} from "@/types/database";

interface SettingsAccordionCardProps {
  id: string;
  icon: React.ReactNode;
  iconBgClass: string;
  title: string;
  subtitle: string;
  badge?: { text: string; tone: "emerald" | "slate" };
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

function SettingsAccordionCard({
  id,
  icon,
  iconBgClass,
  title,
  subtitle,
  badge,
  isOpen,
  onToggle,
  children,
}: SettingsAccordionCardProps) {
  const panelId = `settings-panel-${id}`;

  return (
    <section
      className={`rounded-2xl border bg-white transition-all duration-200 ${
        isOpen
          ? "border-slate-300 shadow-xs"
          : "border-[var(--color-border)] hover:border-slate-300"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className="flex min-h-16 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBgClass}`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-[var(--color-foreground)]">
              {title}
            </h2>
            <p className="truncate text-xs text-[var(--color-muted-foreground)]">
              {subtitle}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {badge ? (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                badge.tone === "emerald"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {badge.text}
            </span>
          ) : null}
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform duration-250 ease-out ${
              isOpen ? "rotate-180 text-[var(--color-primary)]" : ""
            }`}
            aria-hidden="true"
          />
        </div>
      </button>

      <div
        id={panelId}
        role="region"
        aria-hidden={!isOpen}
        className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div
            className={`border-t border-[var(--color-border)] px-4 pb-4 pt-4 transition-all duration-250 ease-out ${
              isOpen
                ? "translate-y-0 opacity-100"
                : "pointer-events-none -translate-y-2 opacity-0"
            }`}
          >
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

interface SettingsViewProps {
  profile: Profile;
  storeSettings: StoreSettings | null;
  storeIntegrations: StoreIntegrations | null;
  accounts: Profile[];
}

export function SettingsView({
  profile,
  storeSettings,
  storeIntegrations,
  accounts,
}: SettingsViewProps) {
  const isOwner = profile.role === "owner";

  // Store settings state
  const [storeName, setStoreName] = useState(
    storeSettings?.store_name ?? "ร้านเสื้อผ้าของฉัน"
  );
  const [promptpayId, setPromptpayId] = useState(
    storeSettings?.promptpay_id ?? ""
  );
  const [promptpayName, setPromptpayName] = useState(
    storeSettings?.promptpay_name ?? ""
  );
  const [bankQrUrl, setBankQrUrl] = useState<string | null>(
    storeSettings?.bank_qr_url ?? null
  );
  const [uploadingQr, setUploadingQr] = useState(false);
  const [storeMsg, setStoreMsg] = useState<string | null>(null);
  const [storeErr, setStoreErr] = useState<string | null>(null);

  // LINE Messaging API state
  const [lineToken, setLineToken] = useState(
    storeIntegrations?.line_channel_token ?? ""
  );
  const [lineTargetId, setLineTargetId] = useState(
    storeIntegrations?.line_target_id ?? ""
  );
  const [autoLineSummaryEnabled, setAutoLineSummaryEnabled] = useState(
    Boolean(storeIntegrations?.auto_line_summary_enabled)
  );
  const [lineMsg, setLineMsg] = useState<string | null>(null);
  const [lineErr, setLineErr] = useState<string | null>(null);

  // Create account state
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("staff");
  const [acctMsg, setAcctMsg] = useState<string | null>(null);
  const [acctErr, setAcctErr] = useState<string | null>(null);

  // Reset password state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");

  const [openSection, setOpenSection] = useState<
    "store" | "line" | "accounts" | null
  >(null);

  const [isPending, startTransition] = useTransition();

  async function handleBankQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setStoreErr("รูป QR ต้องมีขนาดไม่เกิน 5MB");
      return;
    }

    setStoreErr(null);
    setUploadingQr(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const filePath = `store/bank-qr-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(filePath, file, { upsert: true });

      if (uploadError) {
        setStoreErr(`อัปโหลดรูป QR ไม่สำเร็จ: ${uploadError.message}`);
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("product-images").getPublicUrl(filePath);
      setBankQrUrl(publicUrl);
    } catch {
      setStoreErr("เกิดข้อผิดพลาดระหว่างอัปโหลดรูป QR");
    } finally {
      setUploadingQr(false);
    }
  }

  function handleSaveStore(e: React.FormEvent) {
    e.preventDefault();
    setStoreMsg(null);
    setStoreErr(null);

    startTransition(async () => {
      const res = await updateStoreSettingsAction({
        storeName,
        promptpayId,
        promptpayName,
        bankQrUrl,
      });
      if (!res.ok) {
        setStoreErr(res.error ?? "บันทึกข้อมูลร้านไม่สำเร็จ");
        return;
      }
      setStoreMsg("บันทึกข้อมูลร้านและช่องทางรับเงินแล้ว");
    });
  }

  function handleSaveLine(e: React.FormEvent) {
    e.preventDefault();
    setLineMsg(null);
    setLineErr(null);

    startTransition(async () => {
      const res = await updateLineSettingsAction({
        lineChannelToken: lineToken,
        lineTargetId,
        autoLineSummaryEnabled,
      });
      if (!res.ok) {
        setLineErr(res.error ?? "บันทึกการตั้งค่า LINE ไม่สำเร็จ");
        return;
      }
      setLineMsg("บันทึกการตั้งค่า LINE เรียบร้อยแล้ว");
    });
  }

  function handleTestLine() {
    setLineMsg(null);
    setLineErr(null);

    startTransition(async () => {
      const res = await testLineMessageAction(lineToken, lineTargetId);
      if (!res.ok) {
        setLineErr(res.error ?? "ทดสอบส่ง LINE ไม่สำเร็จ");
        return;
      }
      setLineMsg("ส่งข้อความทดสอบเข้า LINE สำเร็จแล้ว!");
    });
  }

  function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    setAcctMsg(null);
    setAcctErr(null);

    startTransition(async () => {
      const res = await createUserAccountAction({
        username: newUsername,
        displayName: newDisplayName,
        password: newPassword,
        role: newRole,
      });
      if (!res.ok) {
        setAcctErr(res.error ?? "สร้างบัญชีไม่สำเร็จ");
        return;
      }
      setNewUsername("");
      setNewDisplayName("");
      setNewPassword("");
      setAcctMsg("สร้างบัญชีผู้ใช้งานเรียบร้อยแล้ว");
    });
  }

  function handleToggleActive(target: Profile) {
    setAcctErr(null);
    startTransition(async () => {
      const res = await toggleUserActiveAction(target.id, !target.is_active);
      if (!res.ok) {
        setAcctErr(res.error ?? "เปลี่ยนสถานะไม่สำเร็จ");
      }
    });
  }

  function handleResetPassword(targetId: string) {
    setAcctErr(null);
    setAcctMsg(null);
    startTransition(async () => {
      const res = await resetUserPasswordAction(targetId, resetPasswordVal);
      if (!res.ok) {
        setAcctErr(res.error ?? "เปลี่ยนรหัสผ่านไม่สำเร็จ");
        return;
      }
      setResetTargetId(null);
      setResetPasswordVal("");
      setAcctMsg("เปลี่ยนรหัสผ่านเรียบร้อยแล้ว");
    });
  }

  return (
    <div className="animate-fade-in space-y-5">
      <div>
        <h1 className="text-lg font-bold text-[var(--color-foreground)]">
          {isOwner ? "ตั้งค่าร้าน & บัญชีผู้ใช้" : "ข้อมูลบัญชีผู้ใช้"}
        </h1>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          จัดการบัญชีที่กำลังใช้งาน{isOwner ? " และตั้งค่าช่องทางรับเงิน/LINE" : ""}
        </p>
      </div>

      {/* Current Account Card */}
      <section className="rounded-xl border border-[var(--color-border)] bg-white p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-base font-semibold text-[var(--color-foreground)]">
              {profile.display_name}
            </p>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              ชื่อผู้ใช้: <span className="font-mono">{profile.username}</span> ·{" "}
              {isOwner ? "เจ้าของร้าน" : "พนักงานขาย"}
            </p>
          </div>
          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 text-xs font-semibold text-[var(--color-destructive)] transition-colors hover:bg-red-100"
            >
              <LogOut className="h-4 w-4" />
              <span>ออกจากระบบ</span>
            </button>
          </form>
        </div>
      </section>

      {isOwner ? (
        <div className="space-y-3">
          {/* Store, PromptPay & Bank QR Settings */}
          <SettingsAccordionCard
            id="store"
            icon={<Store className="h-4 w-4 text-[var(--color-primary)]" />}
            iconBgClass="bg-slate-100"
            title="ข้อมูลร้าน พร้อมเพย์ & QR ธนาคาร"
            subtitle={`${storeName} · ${promptpayId.trim() ? "ตั้งพร้อมเพย์แล้ว" : "ยังไม่ตั้งพร้อมเพย์"}${bankQrUrl ? " · มี QR ธนาคาร" : ""}`}
            isOpen={openSection === "store"}
            onToggle={() =>
              setOpenSection((prev) => (prev === "store" ? null : "store"))
            }
          >
            <form onSubmit={handleSaveStore} className="space-y-3">
              <div>
                <label
                  htmlFor="setting-store-name"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  ชื่อร้าน
                </label>
                <input
                  id="setting-store-name"
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="setting-pp-id"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    เบอร์พร้อมเพย์ / เลข 13 หลัก
                  </label>
                  <input
                    id="setting-pp-id"
                    type="tel"
                    inputMode="numeric"
                    value={promptpayId}
                    onChange={(e) => setPromptpayId(e.target.value)}
                    placeholder="เช่น 0812345678"
                    className="min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setting-pp-name"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    ชื่อบัญชีรับเงิน (แสดงใต้ QR)
                  </label>
                  <input
                    id="setting-pp-name"
                    type="text"
                    value={promptpayName}
                    onChange={(e) => setPromptpayName(e.target.value)}
                    placeholder="เช่น น.ส. เมย์ ใจดี"
                    className="min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--color-border)] bg-slate-50 p-3">
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-foreground)]">
                  รูป QR ธนาคารของร้าน (ทางเลือกเสริมนอกจากพร้อมเพย์)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  {bankQrUrl ? (
                    <Image
                      src={bankQrUrl}
                      alt="ตัวอย่างรูป QR ธนาคาร"
                      width={80}
                      height={80}
                      className="h-20 w-20 rounded-lg border border-[var(--color-border)] bg-white object-contain"
                    />
                  ) : null}
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border)] bg-white px-3 text-xs font-medium hover:bg-slate-100">
                    <Upload className="h-4 w-4" />
                    <span>
                      {uploadingQr ? "กำลังอัปโหลด..." : "อัปโหลดรูป QR ธนาคาร"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleBankQrUpload}
                      disabled={uploadingQr}
                      className="sr-only"
                    />
                  </label>
                  {bankQrUrl ? (
                    <button
                      type="button"
                      onClick={() => setBankQrUrl(null)}
                      className="cursor-pointer text-xs text-[var(--color-destructive)] hover:underline"
                    >
                      ลบรูป QR
                    </button>
                  ) : null}
                </div>
              </div>

              {openSection === "store" && promptpayId.trim() ? (
                <div className="pt-1">
                  <p className="mb-1.5 text-xs text-[var(--color-muted-foreground)]">
                    ตัวอย่าง QR พร้อมเพย์:
                  </p>
                  <PromptPayQr
                    promptpayId={promptpayId}
                    accountName={promptpayName}
                  />
                </div>
              ) : null}

              {storeErr ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[var(--color-destructive)]">
                  {storeErr}
                </div>
              ) : null}
              {storeMsg ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <Check className="h-4 w-4" />
                  <span>{storeMsg}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={isPending || uploadingQr}
                className="min-h-11 w-full cursor-pointer rounded-xl bg-[var(--color-primary)] text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                {isPending ? "กำลังบันทึก..." : "บันทึกข้อมูลร้าน"}
              </button>
            </form>
          </SettingsAccordionCard>

          {/* LINE Daily Summary Integration */}
          <SettingsAccordionCard
            id="line"
            icon={<MessageSquareText className="h-4 w-4 text-emerald-700" />}
            iconBgClass="bg-emerald-50"
            title="แจ้งเตือนสรุปยอดขายเข้า LINE"
            subtitle={
              lineToken.trim() && lineTargetId.trim()
                ? autoLineSummaryEnabled
                  ? "เชื่อมต่อแล้ว · ส่งอัตโนมัติ 05:00 น."
                  : "เชื่อมต่อแล้ว · ส่งด้วยตัวเอง"
                : "ยังไม่เชื่อมต่อ"
            }
            badge={
              lineToken.trim() && lineTargetId.trim() && autoLineSummaryEnabled
                ? { text: "เปิดอัตโนมัติ", tone: "emerald" }
                : undefined
            }
            isOpen={openSection === "line"}
            onToggle={() =>
              setOpenSection((prev) => (prev === "line" ? null : "line"))
            }
          >
            <p className="mb-3 text-xs text-[var(--color-muted-foreground)]">
              ใช้ LINE Messaging API (ฟรี) เพื่อส่งสรุปยอดขาย + รายการเสื้อผ้าที่ขายได้ในแต่ละวันเข้าแชทหรือกลุ่ม LINE ของเจ้าของร้าน
            </p>

            <form onSubmit={handleSaveLine} className="space-y-3">
              <div>
                <label
                  htmlFor="line-token"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Channel Access Token (Long-lived)
                </label>
                <input
                  id="line-token"
                  type="password"
                  value={lineToken}
                  onChange={(e) => setLineToken(e.target.value)}
                  placeholder="วาง Channel Access Token จาก LINE Developers"
                  className="min-h-10 w-full rounded-lg border border-[var(--color-border)] px-3 text-xs focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="line-target"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  User ID หรือ Group ID ปลายทาง
                </label>
                <input
                  id="line-target"
                  type="text"
                  value={lineTargetId}
                  onChange={(e) => setLineTargetId(e.target.value)}
                  placeholder="เช่น Uxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="min-h-10 w-full rounded-lg border border-[var(--color-border)] px-3 text-xs focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3">
                <input
                  type="checkbox"
                  checked={autoLineSummaryEnabled}
                  onChange={(e) => setAutoLineSummaryEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[var(--color-primary)]"
                />
                <span className="text-xs">
                  <span className="block font-semibold text-[var(--color-foreground)]">
                    ส่งสรุปยอดขายอัตโนมัติทุกวันเวลา 05:00 น.
                  </span>
                  <span className="block text-[11px] text-[var(--color-muted-foreground)]">
                    สรุปรอบขาย 17:00 – 05:00 น. (ข้ามวันที่ไม่มีบิลขาย)
                    {storeIntegrations?.last_auto_summary_at
                      ? ` · ส่งล่าสุด ${formatDateTimeTH(storeIntegrations.last_auto_summary_at)}`
                      : ""}
                  </span>
                </span>
              </label>

              {lineErr ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[var(--color-destructive)]">
                  {lineErr}
                </div>
              ) : null}
              {lineMsg ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <Check className="h-4 w-4" />
                  <span>{lineMsg}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="submit"
                  disabled={isPending}
                  className="min-h-10 cursor-pointer rounded-xl bg-[var(--color-primary)] text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  บันทึกค่า LINE
                </button>
                <button
                  type="button"
                  disabled={isPending || !lineToken || !lineTargetId}
                  onClick={handleTestLine}
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>ทดสอบส่งเข้า LINE</span>
                </button>
              </div>
            </form>
          </SettingsAccordionCard>

          {/* User Accounts Management */}
          <SettingsAccordionCard
            id="accounts"
            icon={<Shield className="h-4 w-4 text-[var(--color-primary)]" />}
            iconBgClass="bg-slate-100"
            title="บัญชีพนักงาน & เจ้าของร้าน"
            subtitle={`ทั้งหมด ${accounts.length} บัญชี (${accounts.filter((a) => a.is_active).length} ใช้งานอยู่)`}
            isOpen={openSection === "accounts"}
            onToggle={() =>
              setOpenSection((prev) =>
                prev === "accounts" ? null : "accounts"
              )
            }
          >
            <div className="space-y-4">
              <form
              onSubmit={handleCreateAccount}
              className="space-y-3 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3.5"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="new-display-name"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    ชื่อพนักงาน / เจ้าของร้าน
                  </label>
                  <input
                    id="new-display-name"
                    type="text"
                    required
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="เช่น น้องฟ้า (พนักงาน)"
                    className="min-h-10 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-role"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    สิทธิ์การใช้งาน
                  </label>
                  <select
                    id="new-role"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="min-h-10 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  >
                    <option value="staff">
                      พนักงานขาย (ขายหน้าร้าน + เช็คของ)
                    </option>
                    <option value="owner">
                      เจ้าของร้าน (เข้าถึงทุกส่วนรวมรายรับ-จ่าย)
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="new-username"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    ชื่อผู้ใช้ล็อกอิน (ภาษาอังกฤษ)
                  </label>
                  <input
                    id="new-username"
                    type="text"
                    autoCapitalize="none"
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="เช่น staff1"
                    className="min-h-10 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-password"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    รหัสผ่าน (อย่างน้อย 6 ตัว)
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    minLength={6}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••"
                    className="min-h-10 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--color-accent)] px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                <span>สร้างบัญชีผู้ใช้ใหม่</span>
              </button>
            </form>

            {acctErr ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[var(--color-destructive)]">
                {acctErr}
              </div>
            ) : null}
            {acctMsg ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                {acctMsg}
              </div>
            ) : null}

            <div className="divide-y divide-[var(--color-border)]">
              {accounts.map((acc) => {
                const isSelf = acc.id === profile.id;
                return (
                  <div key={acc.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[var(--color-foreground)]">
                            {acc.display_name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              acc.role === "owner"
                                ? "bg-slate-900 text-white"
                                : "bg-emerald-50 text-emerald-800"
                            }`}
                          >
                            {acc.role === "owner" ? "เจ้าของร้าน" : "พนักงาน"}
                          </span>
                          {!acc.is_active ? (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                              ระงับใช้งาน
                            </span>
                          ) : null}
                        </div>
                        <p className="font-mono text-xs text-[var(--color-muted-foreground)]">
                          @{acc.username}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(
                              resetTargetId === acc.id ? null : acc.id
                            );
                            setResetPasswordVal("");
                          }}
                          className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--color-border)] px-2.5 text-xs font-medium hover:bg-slate-50"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>เปลี่ยนรหัส</span>
                        </button>
                        {!isSelf ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleToggleActive(acc)}
                            className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium ${
                              acc.is_active
                                ? "border border-red-200 text-[var(--color-destructive)] hover:bg-red-50"
                                : "border border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                            }`}
                          >
                            {acc.is_active ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>ระงับ</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>เปิดใช้</span>
                              </>
                            )}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {resetTargetId === acc.id ? (
                      <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-slate-50 p-2.5">
                        <input
                          type="password"
                          minLength={6}
                          value={resetPasswordVal}
                          onChange={(e) => setResetPasswordVal(e.target.value)}
                          placeholder="รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)"
                          className="min-h-9 flex-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={isPending || resetPasswordVal.length < 6}
                          onClick={() => handleResetPassword(acc.id)}
                          className="min-h-9 cursor-pointer rounded-lg bg-[var(--color-primary)] px-3 text-xs font-medium text-white disabled:opacity-50"
                        >
                          บันทึก
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            </div>
          </SettingsAccordionCard>
        </div>
      ) : null}
    </div>
  );
}
