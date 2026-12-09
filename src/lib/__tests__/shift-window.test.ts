import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getOvernightShiftWindow,
  getSalePaymentBreakdown,
} from "../shift-window";

describe("shift-window", () => {
  it("computes 24h overnight shift window ending at 05:00 Bangkok time", () => {
    // 2026-12-09 05:00:00+07:00 = 2026-12-08 22:00:00Z
    const now = new Date("2026-12-08T22:00:00.000Z");
    const window = getOvernightShiftWindow(now);
    assert.equal(window.startIso, "2026-12-07T22:00:00.000Z");
    assert.equal(window.endIso, "2026-12-08T22:00:00.000Z");
    assert.ok(window.label.includes("17:00"));
    assert.ok(window.label.includes("05:00"));
  });

  it("splits cash, transfer, and split payment breakdowns accurately", () => {
    assert.deepEqual(
      getSalePaymentBreakdown({
        payment_method: "cash",
        total: 500,
        cash_amount: null,
        transfer_amount: null,
      }),
      { cash: 500, transfer: 0 }
    );

    assert.deepEqual(
      getSalePaymentBreakdown({
        payment_method: "transfer",
        total: 500,
        cash_amount: null,
        transfer_amount: null,
      }),
      { cash: 0, transfer: 500 }
    );

    assert.deepEqual(
      getSalePaymentBreakdown({
        payment_method: "split",
        total: 500,
        cash_amount: 200,
        transfer_amount: 300,
      }),
      { cash: 200, transfer: 300 }
    );
  });
});
