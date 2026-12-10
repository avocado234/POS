import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatProductWithVariant,
  getActiveVariants,
  getCartItemKey,
  getEffectiveVariantCost,
  getEffectiveVariantPrice,
  normalizeVariantInputs,
} from "../variants";
import type { Product, ProductVariant } from "@/types/database";

const baseProduct: Product = {
  id: "prod-1",
  name: "เสื้อยืดคอกลม",
  default_price: 250,
  cost_price: 120,
  stock_qty: 10,
  low_stock_threshold: 5,
  image_url: null,
  color_tag: "#334155",
  is_active: true,
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
  product_variants: [
    {
      id: "var-l",
      product_id: "prod-1",
      label: "L",
      stock_qty: 4,
      low_stock_threshold: 2,
      price_override: 290,
      cost_override: 140,
      sort_order: 2,
      is_active: true,
      created_at: "2026-10-01T00:00:00Z",
      updated_at: "2026-10-01T00:00:00Z",
    },
    {
      id: "var-s",
      product_id: "prod-1",
      label: "S",
      stock_qty: 6,
      low_stock_threshold: 2,
      price_override: null,
      cost_override: null,
      sort_order: 0,
      is_active: true,
      created_at: "2026-10-01T00:00:00Z",
      updated_at: "2026-10-01T00:00:00Z",
    },
    {
      id: "var-old",
      product_id: "prod-1",
      label: "XS",
      stock_qty: 0,
      low_stock_threshold: 2,
      price_override: null,
      cost_override: null,
      sort_order: 1,
      is_active: false,
      created_at: "2026-10-01T00:00:00Z",
      updated_at: "2026-10-01T00:00:00Z",
    },
  ],
};

describe("variants", () => {
  it("generates stable cart keys with and without variantId", () => {
    assert.equal(getCartItemKey("p1"), "p1");
    assert.equal(getCartItemKey("p1", null), "p1");
    assert.equal(getCartItemKey("p1", "v1"), "p1:v1");
  });

  it("filters active variants and sorts by sort_order then label", () => {
    const active = getActiveVariants(baseProduct);
    assert.deepEqual(
      active.map((v) => v.label),
      ["S", "L"]
    );
  });

  it("resolves effective price and cost falling back to parent product", () => {
    const active = getActiveVariants(baseProduct);
    const varS = active[0] as ProductVariant;
    const varL = active[1] as ProductVariant;

    assert.equal(getEffectiveVariantPrice(baseProduct, varS), 250);
    assert.equal(getEffectiveVariantPrice(baseProduct, varL), 290);
    assert.equal(getEffectiveVariantCost(baseProduct, varS), 120);
    assert.equal(getEffectiveVariantCost(baseProduct, varL), 140);
  });

  it("formats product name with optional variant label", () => {
    assert.equal(formatProductWithVariant("เสื้อยืด", null), "เสื้อยืด");
    assert.equal(formatProductWithVariant("เสื้อยืด", "M"), "เสื้อยืด (M)");
  });

  it("normalizes variant drafts and rejects empty or duplicate labels", () => {
    const dup = normalizeVariantInputs([{ label: " m " }, { label: "M" }]);
    assert.equal(dup.ok, false);

    const empty = normalizeVariantInputs([{ label: "   " }]);
    assert.equal(empty.ok, false);

    const valid = normalizeVariantInputs([{ label: " S " }, { label: "M" }]);
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.deepEqual(
        valid.items.map((i) => i.label),
        ["S", "M"]
      );
    }
  });
});
