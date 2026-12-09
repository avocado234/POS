import { formatDateTH, getBangkokDateStr } from "@/lib/format";
import type { Sale } from "@/types/database";

export interface ShiftWindow {
  startIso: string;
  endIso: string;
  label: string;
}

/**
 * Returns the 24-hour window ending at `now` (used for the 05:00 BKK daily cron
 * covering the 17:00 - 05:00 overnight shop shift).
 */
export function getOvernightShiftWindow(now = new Date()): ShiftWindow {
  const endMs = now.getTime();
  const startMs = endMs - 24 * 60 * 60 * 1000;
  const startDate = new Date(startMs);
  const startDayStr = getBangkokDateStr(startDate);
  const endDayStr = getBangkokDateStr(now);

  const startLabel = formatDateTH(`${startDayStr}T12:00:00+07:00`);
  const endLabel = formatDateTH(`${endDayStr}T12:00:00+07:00`);

  return {
    startIso: startDate.toISOString(),
    endIso: now.toISOString(),
    label: `รอบขาย ${startLabel} 17:00 – ${endLabel} 05:00`,
  };
}

export function getSalePaymentBreakdown(
  sale: Pick<Sale, "payment_method" | "total" | "cash_amount" | "transfer_amount">
): { cash: number; transfer: number } {
  const total = Number(sale.total || 0);
  if (sale.payment_method === "cash") {
    return { cash: total, transfer: 0 };
  }
  if (sale.payment_method === "transfer") {
    return { cash: 0, transfer: total };
  }

  const cashAmt = Number(sale.cash_amount ?? 0);
  const transferAmt = Number(sale.transfer_amount ?? 0);
  if (cashAmt > 0 || transferAmt > 0) {
    return { cash: cashAmt, transfer: transferAmt };
  }
  return { cash: 0, transfer: total };
}
