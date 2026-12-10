"use client";

import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search, ShieldCheck } from "lucide-react";
import {
  filterAuditLogs,
  getAuditActionMeta,
  type AuditGroup,
} from "@/lib/audit";
import { formatDateTimeTH } from "@/lib/format";
import type { AuditLog } from "@/types/database";

interface AuditLogViewProps {
  logs: AuditLog[];
}

const TONE_CLASS: Record<"amber" | "red" | "emerald" | "slate", string> = {
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-red-50 text-[var(--color-destructive)] border-red-200",
  emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
  slate: "bg-slate-100 text-slate-700 border-slate-200",
};

export function AuditLogView({ logs }: AuditLogViewProps) {
  const [group, setGroup] = useState<AuditGroup>("all");
  const [actorName, setActorName] = useState("all");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const actors = useMemo(() => {
    const names = new Set<string>();
    for (const log of logs) {
      if (log.actor_name) names.add(log.actor_name);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [logs]);

  const filtered = useMemo(
    () =>
      filterAuditLogs(logs, {
        group,
        actorName,
        query: deferredQuery,
      }),
    [logs, group, actorName, deferredQuery]
  );

  return (
    <div className="space-y-4">
      <div className="animate-slide-up flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Link
            href="/reports"
            aria-label="กลับหน้าสรุปผลประกอบการ"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] bg-white text-[var(--color-foreground)] transition-all duration-150 hover:bg-slate-50 active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="flex items-center gap-1.5 text-lg font-bold text-[var(--color-foreground)]">
              <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" />
              <span>ประวัติการใช้งานพนักงาน</span>
            </h1>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              บันทึกอัตโนมัติ (เฉพาะเจ้าของร้าน · ลบหรือแก้ไขไม่ได้)
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาเลขบิล ชื่อสินค้า หรือชื่อพนักงาน..."
            className="min-h-10 w-full rounded-xl border border-[var(--color-border)] bg-white pl-10 pr-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>

        <select
          value={actorName}
          onChange={(e) => setActorName(e.target.value)}
          aria-label="กรองตามผู้ใช้งาน"
          className="min-h-10 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-foreground)] focus:border-[var(--color-primary)] focus:outline-none"
        >
          <option value="all">ผู้ใช้งานทั้งหมด</option>
          {actors.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { key: "all", label: `ทั้งหมด (${logs.length})` },
            { key: "sales", label: "ขาย / ส่วนลด / ยกเลิกบิล" },
            { key: "stock", label: "รับของ / เช็คสต็อก" },
            { key: "admin", label: "สินค้า / บัญชี" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setGroup(tab.key)}
            className={`min-h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-all duration-150 active:scale-95 ${
              group === tab.key
                ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-white p-8 text-center text-sm text-[var(--color-muted-foreground)]">
          ยังไม่มีประวัติการใช้งานในหมวดนี้
        </div>
      ) : (
        <div
          key={`${group}-${actorName}`}
          className="animate-slide-up space-y-2"
        >
          {filtered.map((log) => {
            const meta = getAuditActionMeta(log.action);
            return (
              <div
                key={log.id}
                className="rounded-xl border border-[var(--color-border)] bg-white p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${TONE_CLASS[meta.tone]}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-xs font-semibold text-[var(--color-foreground)]">
                      {log.actor_name}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                      {log.actor_role === "owner" ? "เจ้าของร้าน" : "พนักงาน"}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] text-[var(--color-muted-foreground)]">
                    {formatDateTimeTH(log.created_at)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-[var(--color-foreground)]">
                  {log.summary}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
