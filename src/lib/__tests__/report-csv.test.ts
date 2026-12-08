import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildReportCsv } from "@/lib/report-csv";
import type { Sale, Transaction } from "@/types/database";

describe("Structured Report CSV", () => {
  it("includes summary header, product names on sales and stock-in, and profit breakdown", () => {
    const sales: Sale[] = [
      {
        id: "s1",
        receipt_no: "INV-20261208-0001",
        subtotal: 700,
        discount: 0,
        total: 700,
        payment_method: "cash",
        cash_received: 1000,
        change_amount: 300,
        status: "completed",
        note: null,
        sold_by: "u1",
        voided_by: null,
        voided_at: null,
        created_at: "2026-12-08T10:00:00+07:00",
        sale_items: [
          {
            id: "si1",
            sale_id: "s1",
            product_id: "p1",
            product_name: "เสื้อแขนยาว",
            qty: 2,
            unit_price: 350,
            unit_cost: 150,
            line_total: 700,
          },
        ],
      },
    ];

    const transactions: Transaction[] = [
      {
        id: "t1",
        type: "income",
        category: "ขายหน้าร้าน",
        amount: 700,
        payment_method: "cash",
        occurred_at: "2026-12-08T10:00:00+07:00",
        note: "บิล INV-20261208-0001",
        reference_sale_id: "s1",
        reference_movement_id: null,
        is_auto: true,
        created_by: "u1",
        created_at: "2026-12-08T10:00:00+07:00",
      },
      {
        id: "t2",
        type: "expense",
        category: "ซื้อสินค้าเข้าร้าน",
        amount: 1500,
        payment_method: "transfer",
        occurred_at: "2026-12-08T09:00:00+07:00",
        note: "รับของเข้า: เสื้อแขนยาว (10 ชิ้น)",
        reference_sale_id: null,
        reference_movement_id: "m1",
        is_auto: true,
        created_by: "u1",
        created_at: "2026-12-08T09:00:00+07:00",
      },
    ];

    const csv = buildReportCsv({
      storeName: "the prow",
      startDate: "2026-12-08",
      endDate: "2026-12-08",
      transactions,
      sales,
      summary: {
        income: 700,
        expense: 1500,
        net: -800,
        chartPoints: [],
        categories: [{ category: "ซื้อสินค้าเข้าร้าน", amount: 1500, pct: 100 }],
      },
      profitSummary: {
        totalRevenue: 650,
        totalDiscount: 50,
        totalCost: 300,
        grossProfit: 350,
        marginPct: 54,
        byProduct: [
          {
            name: "เสื้อแขนยาว",
            qty: 2,
            revenue: 700,
            cost: 300,
            profit: 400,
          },
        ],
      },
    });

    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(csv.includes("หัวข้อสรุปภาพรวม"));
    assert.ok(csv.includes("ส่วนลดท้ายบิลรวม (บาท),50.00"));
    assert.ok(csv.includes("กำไรขั้นต้นจากการขาย (บาท),350.00"));
    assert.ok(csv.includes("เสื้อแขนยาว x2"));
    assert.ok(csv.includes("รับของเข้า: เสื้อแขนยาว (10 ชิ้น)"));
    assert.ok(csv.includes("สรุปยอดขายและกำไรตามรายการสินค้า"));
    assert.ok(csv.includes("เสื้อแขนยาว,2,700.00,300.00,400.00"));
  });
});
