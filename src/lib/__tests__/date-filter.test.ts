import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  filterItemsByBangkokDate,
  resolvePeriodRange,
} from "@/lib/date-filter";

describe("Date Filter Helpers", () => {
  it("resolves all 5 period presets cleanly", () => {
    const today = "2026-12-08";

    assert.deepEqual(resolvePeriodRange("today", today), {
      startDate: "2026-12-08",
      endDate: "2026-12-08",
    });
    assert.deepEqual(resolvePeriodRange("7d", today), {
      startDate: "2026-12-02",
      endDate: "2026-12-08",
    });
    assert.deepEqual(resolvePeriodRange("month", today), {
      startDate: "2026-12-01",
      endDate: "2026-12-08",
    });
    assert.deepEqual(resolvePeriodRange("all", today), {
      startDate: undefined,
      endDate: undefined,
    });
    assert.deepEqual(
      resolvePeriodRange("custom", today, "2026-11-01", "2026-11-30"),
      {
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      }
    );
  });

  it("filters items accurately using Asia/Bangkok local date", () => {
    const records = [
      { id: "1", at: "2026-12-07T16:30:00Z" }, // 2026-12-07 23:30 BKK
      { id: "2", at: "2026-12-07T17:30:00Z" }, // 2026-12-08 00:30 BKK
      { id: "3", at: "2026-12-08T10:00:00+07:00" }, // 2026-12-08 10:00 BKK
    ];

    const dec8Only = filterItemsByBangkokDate(
      records,
      (r) => r.at,
      "2026-12-08",
      "2026-12-08"
    );
    assert.deepEqual(
      dec8Only.map((r) => r.id),
      ["2", "3"]
    );

    const all = filterItemsByBangkokDate(records, (r) => r.at);
    assert.equal(all.length, 3);
  });
});
