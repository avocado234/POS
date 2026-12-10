import {
  getActiveVariants,
  getEffectiveVariantCost,
  getEffectiveVariantPrice,
} from "@/lib/variants";
import type { Product } from "@/types/database";

export const DEAD_STOCK_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export function getDaysAgoIso(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

export interface InventoryValuation {
  totalUnits: number;
  totalCostValue: number;
  totalRetailValue: number;
  potentialProfit: number;
}

export function calculateInventoryValuation(
  products: Product[]
): InventoryValuation {
  let totalUnits = 0;
  let totalCostValue = 0;
  let totalRetailValue = 0;

  for (const p of products) {
    const activeVariants = getActiveVariants(p);
    if (activeVariants.length > 0) {
      for (const v of activeVariants) {
        const vQty = Math.max(Number(v.stock_qty) || 0, 0);
        if (vQty === 0) continue;
        totalUnits += vQty;
        totalCostValue += vQty * Math.max(getEffectiveVariantCost(p, v), 0);
        totalRetailValue +=
          vQty * Math.max(getEffectiveVariantPrice(p, v), 0);
      }
      continue;
    }

    const qty = Math.max(Number(p.stock_qty) || 0, 0);
    if (qty === 0) continue;
    const cost = Math.max(Number(p.cost_price ?? 0) || 0, 0);
    const retail = Math.max(Number(p.default_price) || 0, 0);
    totalUnits += qty;
    totalCostValue += qty * cost;
    totalRetailValue += qty * retail;
  }

  return {
    totalUnits,
    totalCostValue,
    totalRetailValue,
    potentialProfit: totalRetailValue - totalCostValue,
  };
}

export function getDeadStockIds(
  products: Product[],
  soldProductIdsLast30d: Set<string>,
  nowMs = Date.now(),
  thresholdDays = DEAD_STOCK_DAYS
): Set<string> {
  const deadIds = new Set<string>();
  const minAgeMs = thresholdDays * DAY_MS;

  for (const p of products) {
    if (Number(p.stock_qty) <= 0) continue;
    if (soldProductIdsLast30d.has(p.id)) continue;

    const createdMs = Date.parse(p.created_at);
    if (!Number.isFinite(createdMs)) continue;
    if (nowMs - createdMs >= minAgeMs) {
      deadIds.add(p.id);
    }
  }

  return deadIds;
}
