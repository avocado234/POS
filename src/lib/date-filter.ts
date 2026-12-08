import { getBangkokDateStr } from "@/lib/format";

export type ReportPeriod = "today" | "7d" | "month" | "all" | "custom";

export interface DateRange {
  startDate?: string;
  endDate?: string;
}

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(ms)) return dateStr;
  return new Date(ms + deltaDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

export function resolvePeriodRange(
  period: ReportPeriod,
  today: string,
  customStart?: string,
  customEnd?: string
): DateRange {
  switch (period) {
    case "today":
      return { startDate: today, endDate: today };
    case "7d":
      return { startDate: shiftDateStr(today, -6), endDate: today };
    case "month":
      return { startDate: `${today.slice(0, 7)}-01`, endDate: today };
    case "all":
      return { startDate: undefined, endDate: undefined };
    case "custom":
      return {
        startDate: customStart || today,
        endDate: customEnd || today,
      };
  }
}

export function filterItemsByBangkokDate<T>(
  items: T[],
  getIso: (item: T) => string,
  startDate?: string,
  endDate?: string
): T[] {
  if (!startDate && !endDate) {
    return items;
  }

  return items.filter((item) => {
    const dayStr = getBangkokDateStr(new Date(getIso(item)));
    if (startDate && dayStr < startDate) return false;
    if (endDate && dayStr > endDate) return false;
    return true;
  });
}
