"use client";

import { formatBaht } from "@/lib/format";

export interface DailyCashflowPoint {
  date: string;
  label: string;
  income: number;
  expense: number;
}

interface CashflowBarChartProps {
  points: DailyCashflowPoint[];
}

export function CashflowBarChart({ points }: CashflowBarChartProps) {
  if (points.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-[var(--color-muted-foreground)]">
        ยังไม่มีข้อมูลกราฟในช่วงเวลานี้
      </p>
    );
  }

  const maxVal = Math.max(
    100,
    ...points.map((p) => Math.max(p.income, p.expense))
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-4 text-xs">
        <span className="flex items-center gap-1.5 text-[var(--color-muted-foreground)]">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
          รายรับ
        </span>
        <span className="flex items-center gap-1.5 text-[var(--color-muted-foreground)]">
          <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
          รายจ่าย
        </span>
      </div>

      <div className="flex h-44 items-end gap-2 overflow-x-auto pb-1">
        {points.map((point) => {
          const incomePct = Math.round((point.income / maxVal) * 100);
          const expensePct = Math.round((point.expense / maxVal) * 100);
          return (
            <div
              key={point.date}
              className="flex min-w-10 flex-1 flex-col items-center gap-1.5"
              title={`${point.label}: รับ ${formatBaht(point.income)} / จ่าย ${formatBaht(point.expense)}`}
            >
              <div className="flex h-32 w-full items-end justify-center gap-1">
                <div
                  className="w-3 rounded-t bg-emerald-600 transition-all"
                  style={{ height: `${Math.max(incomePct, point.income > 0 ? 4 : 0)}%` }}
                />
                <div
                  className="w-3 rounded-t bg-red-500 transition-all"
                  style={{ height: `${Math.max(expensePct, point.expense > 0 ? 4 : 0)}%` }}
                />
              </div>
              <span className="tabular-nums text-[10px] text-[var(--color-muted-foreground)]">
                {point.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
