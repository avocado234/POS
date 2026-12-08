import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateDailyCashSummary,
  calculateGrossProfit,
  formatDailyLineSummary,
} from "../daily-summary";
import type { SaleItem } from "../../types/database";

describe("Daily Cash & Gross Profit Summary", () => {
  it("computes expected cash drawer and exact/over/short diff", () => {
    const exact = calculateDailyCashSummary({
      openingCash: 1000,
      cashSales: 2500,
      cashExpenses: 300,
      actualCash: 3200,
    });
    assert.equal(exact.expectedCash, 3200);
    assert.equal(exact.diff, 0);
    assert.equal(exact.status, "exact");

    const short = calculateDailyCashSummary({
      openingCash: 1000,
      cashSales: 1000,
      cashExpenses: 0,
      actualCash: 1950,
    });
    assert.equal(short.diff, -50);
    assert.equal(short.status, "short");

    const over = calculateDailyCashSummary({
      openingCash: 500,
      cashSales: 500,
      cashExpenses: 100,
      actualCash: 920,
    });
    assert.equal(over.diff, 20);
    assert.equal(over.status, "over");
  });

  it("calculates gross profit and margin from sale_items", () => {
    const items: SaleItem[] = [
      {
        id: "1",
        sale_id: "s1",
        product_id: "p1",
        product_name: "เสื้อยืด",
        qty: 3,
        unit_price: 200,
        unit_cost: 100,
        line_total: 600,
      },
      {
        id: "2",
        sale_id: "s1",
        product_id: "p2",
        product_name: "เสื้อคอปก",
        qty: 1,
        unit_price: 400,
        unit_cost: 250,
        line_total: 400,
      },
    ];

    const summary = calculateGrossProfit(items);
    assert.equal(summary.totalRevenue, 1000);
    assert.equal(summary.totalCost, 550);
    assert.equal(summary.grossProfit, 450);
    assert.equal(summary.marginPct, 45);
    assert.equal(summary.byProduct[0]?.name, "เสื้อยืด");
    assert.equal(summary.byProduct[0]?.profit, 300);
  });

  it("formats readable Thai LINE daily summary", () => {
    const text = formatDailyLineSummary({
      storeName: "ร้านเสื้อผ้าเมย์",
      dateLabel: "08 ธ.ค. 69",
      salesCount: 4,
      totalSales: 1500,
      cashSales: 1000,
      transferSales: 500,
      totalExpenses: 200,
      netCashflow: 1300,
      grossProfit: 650,
      itemsSold: [{ name: "เสื้อยืด", qty: 5, revenue: 1000 }],
      closing: { expectedCash: 1800, actualCash: 1800, diff: 0 },
    });

    assert.ok(text.includes("ร้านเสื้อผ้าเมย์"));
    assert.ok(text.includes("จำนวนบิล: 4 บิล"));
    assert.ok(text.includes("เสื้อยืด ×5"));
    assert.ok(text.includes("ตรงพอดี"));
  });
});
