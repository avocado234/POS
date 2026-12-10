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

  it("uses per-variant cost_override and price_override when product has active variants", () => {
    const result = calculateInventoryValuation([
      makeProduct({
        id: "p-var",
        cost_price: 50,
        default_price: 250,
        stock_qty: 5,
        product_variants: [
          {
            id: "v-s",
            product_id: "p-var",
            label: "S",
            stock_qty: 2,
            low_stock_threshold: 1,
            price_override: null,
            cost_override: null,
            sort_order: 0,
            is_active: true,
            created_at: "2026-10-01T00:00:00Z",
            updated_at: "2026-10-01T00:00:00Z",
          },
          {
            id: "v-xl",
            product_id: "p-var",
            label: "XL",
            stock_qty: 3,
            low_stock_threshold: 1,
            price_override: 290,
            cost_override: 80,
            sort_order: 1,
            is_active: true,
            created_at: "2026-10-01T00:00:00Z",
            updated_at: "2026-10-01T00:00:00Z",
          },
        ],
      }),
    ]);

    // 2 * (50 cost, 250 retail) + 3 * (80 cost, 290 retail) = 340 cost, 1370 retail
    assert.deepEqual(result, {
      totalUnits: 5,
      totalCostValue: 340,
      totalRetailValue: 1370,
      potentialProfit: 1030,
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
