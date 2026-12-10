import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addHeldBill,
  MAX_HELD_BILLS,
  reconcileHeldBillItems,
  removeHeldBill,
} from "../held-bills";
import type { CartItem, HeldBill, Product } from "@/types/database";

const sampleProduct: Product = {
  id: "p-1",
  name: "เสื้อยืด",
  default_price: 250,
  cost_price: 120,
  stock_qty: 3,
  low_stock_threshold: 5,
  image_url: null,
  color_tag: "#334155",
  is_active: true,
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
};

describe("held-bills", () => {
  it("caps held bills at MAX_HELD_BILLS and prepends newest first", () => {
    let bills: HeldBill[] = [];
    for (let i = 1; i <= MAX_HELD_BILLS + 3; i++) {
      bills = addHeldBill(
        bills,
        { label: `ลูกค้า ${i}`, items: [], discount: 0, note: "" },
        new Date(1_700_000_000_000 + i * 1000)
      );
    }
    assert.equal(bills.length, MAX_HELD_BILLS);
    assert.equal(bills[0]?.label, `ลูกค้า ${MAX_HELD_BILLS + 3}`);
  });

  it("removes a held bill by id", () => {
    const bills = addHeldBill(
      [],
      { label: "เสื้อฟ้า", items: [], discount: 0, note: "" },
      new Date(1_700_000_000_000)
    );
    assert.deepEqual(removeHeldBill(bills, bills[0].id), []);
  });

  it("reconciles held bill items against live stock and reports warnings", () => {
    const items: CartItem[] = [
      {
        productId: "p-1",
        name: "เสื้อยืด",
        unitPrice: 240,
        qty: 5,
        maxStock: 10,
        colorTag: "#334155",
      },
      {
        productId: "p-missing",
        name: "กางเกง",
        unitPrice: 300,
        qty: 1,
        maxStock: 2,
        colorTag: "#334155",
      },
    ];

    const { restored, warnings } = reconcileHeldBillItems(items, [sampleProduct]);
    assert.equal(restored.length, 1);
    assert.equal(restored[0]?.productId, "p-1");
    assert.equal(restored[0]?.qty, 3);
    assert.equal(restored[0]?.maxStock, 3);
    assert.equal(restored[0]?.unitPrice, 240);
    assert.equal(warnings.length, 2);
  });

  it("reconciles variant items against live product_variants stock and drops out-of-stock variants", () => {
    const productWithVariants: Product = {
      ...sampleProduct,
      id: "p-var",
      name: "ชุดนอน",
      stock_qty: 2,
      product_variants: [
        {
          id: "v-m",
          product_id: "p-var",
          label: "M",
          stock_qty: 2,
          low_stock_threshold: 1,
          price_override: null,
          sort_order: 0,
          is_active: true,
          created_at: "2026-10-01T00:00:00Z",
          updated_at: "2026-10-01T00:00:00Z",
        },
        {
          id: "v-l",
          product_id: "p-var",
          label: "L",
          stock_qty: 0,
          low_stock_threshold: 1,
          price_override: null,
          sort_order: 1,
          is_active: true,
          created_at: "2026-10-01T00:00:00Z",
          updated_at: "2026-10-01T00:00:00Z",
        },
      ],
    };

    const items: CartItem[] = [
      {
        productId: "p-var",
        variantId: "v-m",
        variantLabel: "M",
        name: "ชุดนอน",
        unitPrice: 250,
        qty: 4,
        maxStock: 5,
        colorTag: "#334155",
      },
      {
        productId: "p-var",
        variantId: "v-l",
        variantLabel: "L",
        name: "ชุดนอน",
        unitPrice: 250,
        qty: 1,
        maxStock: 1,
        colorTag: "#334155",
      },
    ];

    const { restored, warnings } = reconcileHeldBillItems(items, [
      productWithVariants,
    ]);
    assert.equal(restored.length, 1);
    assert.equal(restored[0]?.key, "p-var:v-m");
    assert.equal(restored[0]?.qty, 2);
    assert.equal(restored[0]?.maxStock, 2);
    assert.equal(warnings.length, 2);
  });
});
