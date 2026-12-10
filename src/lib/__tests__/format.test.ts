import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatBaht,
  formatDateTH,
  formatDateTimeTH,
  formatTimeTH,
  getBangkokDateStr,
  toBangkokDayRange,
} from "../format";

describe("format", () => {
  it("formats Baht currency cleanly and guards against NaN/Infinity", () => {
    assert.ok(formatBaht(1250).includes("1,250"));
    assert.ok(formatBaht(1250, true).includes("1,250.00"));
    assert.ok(formatBaht(-50).includes("50"));
    assert.ok(formatBaht(Number.NaN).includes("0"));
    assert.ok(formatBaht(Number.POSITIVE_INFINITY).includes("0"));
  });

  it("resolves Asia/Bangkok date accurately across UTC midnight", () => {
    // 16:59:59 UTC = 23:59:59 BKK (same day)
    assert.equal(
      getBangkokDateStr(new Date("2026-12-08T16:59:59.000Z")),
      "2026-12-08"
    );
    // 17:30:00 UTC = 00:30:00 BKK (next day)
    assert.equal(
      getBangkokDateStr(new Date("2026-12-08T17:30:00.000Z")),
      "2026-12-09"
    );
  });

  it("builds +07:00 ISO day bounds and formats Thai dates/times", () => {
    assert.deepEqual(toBangkokDayRange("2026-12-09", "2026-12-10"), {
      startIso: "2026-12-09T00:00:00+07:00",
      endIso: "2026-12-10T23:59:59.999+07:00",
    });
    const iso = "2026-12-09T10:30:00+07:00";
    assert.ok(formatDateTH(iso).length > 0);
    assert.ok(formatTimeTH(iso).includes("10:30"));
    assert.ok(formatDateTimeTH(iso).includes("10:30"));
  });
});
