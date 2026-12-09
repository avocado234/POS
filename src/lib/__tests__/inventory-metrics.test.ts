import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateInventoryValuation,
  getDeadStockIds,
} from "../inventory-metrics";
import type { Product } from "@/types/database";

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: "p-1",
    name: "เสื้อ",
    default_price: 300,
    cost_price: 150,
    stock_qty: 10,
    low_stock_threshold: 5,
    image_url: null,
    color_tag: "#334155",
    is_active: true,
    created_at: "2026-10-01T00:00:00Z",
    updated_at: "2026-10-01T00:00:00Z",
    ...overrides,
  };
}

describe("inventory-metrics", () => {
  it("calculates cost value, retail value, and potential profit", () => {
    const result = calculateInventoryValuation([
      makeProduct({ id: "1", stock_qty: 4, cost_price: 100, default_price: 250 }),
      makeProduct({ id: "2", stock_qty: 0, cost_price: 500, default_price: 900 }),
      makeProduct({ id: "3", stock_qty: 2, cost_price: 200, default_price: 350 }),
    ]);

    assert.deepEqual(result, {
      totalUnits: 6,
      totalCostValue: 800,
      totalRetailValue: 1700,
      potentialProfit: 900,
    });
  });

  it("flags products older than 30 days with stock > 0 and no recent sales as dead stock", () => {
    const nowMs = Date.parse("2026-12-09T12:00:00Z");
    const products = [
      makeProduct({ id: "old-unsold", stock_qty: 5, created_at: "2026-10-01T00:00:00Z" }),
      makeProduct({ id: "old-sold", stock_qty: 5, created_at: "2026-10-01T00:00:00Z" }),
      makeProduct({ id: "old-empty", stock_qty: 0, created_at: "2026-10-01T00:00:00Z" }),
      makeProduct({ id: "new-unsold", stock_qty: 5, created_at: "2026-11-25T00:00:00Z" }),
    ];

    const deadIds = getDeadStockIds(products, new Set(["old-sold"]), nowMs, 30);
    assert.deepEqual(Array.from(deadIds), ["old-unsold"]);
  });
});
