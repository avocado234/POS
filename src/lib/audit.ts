import type { AuditAction, AuditLog } from "@/types/database";

export type AuditGroup = "all" | "sales" | "stock" | "admin";

export interface AuditActionMeta {
  label: string;
  group: Exclude<AuditGroup, "all">;
  tone: "amber" | "red" | "emerald" | "slate";
}

export const AUDIT_ACTION_META: Record<AuditAction, AuditActionMeta> = {
  sale_price_override: {
    label: "แก้ราคาขาย",
    group: "sales",
    tone: "amber",
  },
  sale_discount: {
    label: "ลดราคาท้ายบิล",
    group: "sales",
    tone: "amber",
  },
  sale_void: {
    label: "ยกเลิกบิล",
    group: "sales",
    tone: "red",
  },
  stock_in: {
    label: "รับของเข้า",
    group: "stock",
    tone: "emerald",
  },
  stock_audit: {
    label: "เช็คสต็อกจริง",
    group: "stock",
    tone: "amber",
  },
  product_update: {
    label: "แก้ไขสินค้า",
    group: "admin",
    tone: "slate",
  },
  product_delete: {
    label: "ลบสินค้า",
    group: "admin",
    tone: "red",
  },
  account_create: {
    label: "สร้างบัญชี",
    group: "admin",
    tone: "slate",
  },
  account_toggle: {
    label: "เปิด/ระงับบัญชี",
    group: "admin",
    tone: "amber",
  },
  account_password_reset: {
    label: "เปลี่ยนรหัสผ่าน",
    group: "admin",
    tone: "slate",
  },
};

export function getAuditActionMeta(action: string): AuditActionMeta {
  if (action in AUDIT_ACTION_META) {
    return AUDIT_ACTION_META[action as AuditAction];
  }
  return { label: action, group: "admin", tone: "slate" };
}

export function filterAuditLogs(
  logs: AuditLog[],
  filters: { group: AuditGroup; actorName: string; query: string }
): AuditLog[] {
  const q = filters.query.trim().toLowerCase();
  return logs.filter((log) => {
    const meta = getAuditActionMeta(log.action);
    if (filters.group !== "all" && meta.group !== filters.group) {
      return false;
    }
    if (filters.actorName !== "all" && log.actor_name !== filters.actorName) {
      return false;
    }
    if (q) {
      const hay = `${log.summary} ${log.actor_name} ${meta.label}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
