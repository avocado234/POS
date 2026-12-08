"use client";

import { useState } from "react";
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

function formatAxisBaht(value: number): string {
  if (value >= 1000) {
    const k = value / 1000;
    return `฿${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `฿${Math.round(value)}`;
}

function buildPolyline(coords: Array<{ x: number; y: number }>): string {
  return coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

function buildAreaPath(
  coords: Array<{ x: number; y: number }>,
  baseY: number
): string {
  if (coords.length === 0) return "";
  const first = coords[0]!;
  const last = coords[coords.length - 1]!;
  const line = coords
    .map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  return `${line} L${last.x.toFixed(1)},${baseY.toFixed(1)} L${first.x.toFixed(1)},${baseY.toFixed(1)} Z`;
}

export function CashflowBarChart({ points }: CashflowBarChartProps) {
  const defaultIndex = (() => {
    for (let i = points.length - 1; i >= 0; i--) {
      if ((points[i]?.income ?? 0) > 0 || (points[i]?.expense ?? 0) > 0) {
        return i;
      }
    }
    return Math.max(points.length - 1, 0);
  })();

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-[var(--color-muted-foreground)]">
        ยังไม่มีข้อมูลกราฟในช่วงเวลานี้
      </p>
    );
  }

  const hasAnyValue = points.some((p) => p.income > 0 || p.expense > 0);
  const rawMax = Math.max(
    100,
    ...points.map((p) => Math.max(p.income, p.expense))
  );
  const maxVal = Math.ceil(rawMax / 100) * 100;

  const activeIndex =
    selectedIndex !== null && selectedIndex < points.length
      ? selectedIndex
      : defaultIndex;
  const activePoint = points[activeIndex] ?? points[points.length - 1]!;

  // SVG coordinate system
  const width = 560;
  const height = 190;
  const padLeft = 46;
  const padRight = 16;
  const padTop = 14;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baseY = padTop + plotH;

  const xFor = (idx: number) =>
    points.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (points.length - 1)) * plotW;

  const yFor = (val: number) =>
    baseY - (Math.min(Math.max(val, 0), maxVal) / maxVal) * plotH;

  const incomeCoords = points.map((p, i) => ({
    x: xFor(i),
    y: yFor(p.income),
  }));
  const expenseCoords = points.map((p, i) => ({
    x: xFor(i),
    y: yFor(p.expense),
  }));

  const ticks = [0, maxVal / 2, maxVal];
  const labelStep = points.length > 8 ? 2 : 1;

  return (
    <div className="space-y-2.5">
      {/* Selected day summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-muted)]/60 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-[var(--color-foreground)]">
            วันที่ {activePoint.label}
          </span>
          <span className="tabular-nums font-medium text-emerald-700">
            รับ {formatBaht(activePoint.income)}
          </span>
          <span className="tabular-nums font-medium text-[var(--color-destructive)]">
            จ่าย {formatBaht(activePoint.expense)}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[var(--color-muted-foreground)]">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            รายรับ
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-600" />
            รายจ่าย
          </span>
        </div>
      </div>

      {!hasAnyValue ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] py-8 text-center text-xs text-[var(--color-muted-foreground)]">
          ยังไม่มีรายการรับ–จ่ายในช่วงเวลานี้ (เมื่อมีบิลขายหรือรายจ่าย กราฟเส้นจะแสดงอัตโนมัติ)
        </div>
      ) : (
        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-48 w-full select-none"
            role="img"
            aria-label="กราฟเส้นเปรียบเทียบรายรับและรายจ่ายรายวัน"
          >
            {/* Horizontal grid lines + Y-axis labels */}
            {ticks.map((tick) => {
              const y = yFor(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray={tick === 0 ? undefined : "4 4"}
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 6}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {formatAxisBaht(tick)}
                  </text>
                </g>
              );
            })}

            {/* Area fills */}
            {points.length > 1 ? (
              <>
                <path
                  d={buildAreaPath(incomeCoords, baseY)}
                  fill="#059669"
                  fillOpacity="0.10"
                />
                <path
                  d={buildAreaPath(expenseCoords, baseY)}
                  fill="#dc2626"
                  fillOpacity="0.08"
                />
              </>
            ) : null}

            {/* Trend lines */}
            {points.length > 1 ? (
              <>
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={buildPolyline(incomeCoords)}
                />
                <polyline
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={buildPolyline(expenseCoords)}
                />
              </>
            ) : null}

            {/* Active vertical guide */}
            <line
              x1={xFor(activeIndex)}
              y1={padTop}
              x2={xFor(activeIndex)}
              y2={baseY}
              stroke="#94a3b8"
              strokeDasharray="3 3"
              strokeWidth="1"
            />

            {/* Data points & interactive hit targets */}
            {points.map((point, idx) => {
              const isSelected = idx === activeIndex;
              const inc = incomeCoords[idx]!;
              const exp = expenseCoords[idx]!;
              return (
                <g
                  key={point.date}
                  className="cursor-pointer"
                  onClick={() => setSelectedIndex(idx)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  {/* Invisible wider tap target */}
                  <rect
                    x={inc.x - 16}
                    y={padTop}
                    width="32"
                    height={plotH + 22}
                    fill="transparent"
                  />

                  <circle
                    cx={exp.x}
                    cy={exp.y}
                    r={isSelected ? 5 : 3.2}
                    fill="#ffffff"
                    stroke="#dc2626"
                    strokeWidth={isSelected ? 2.5 : 2}
                  />
                  <circle
                    cx={inc.x}
                    cy={inc.y}
                    r={isSelected ? 5.5 : 3.5}
                    fill="#ffffff"
                    stroke="#059669"
                    strokeWidth={isSelected ? 2.5 : 2}
                  />

                  {idx % labelStep === 0 || idx === points.length - 1 ? (
                    <text
                      x={inc.x}
                      y={height - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight={isSelected ? "700" : "400"}
                      fill={isSelected ? "#0f172a" : "#64748b"}
                    >
                      {point.label}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
