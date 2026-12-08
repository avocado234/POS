import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildCsvWithBom } from "../csv";

describe("CSV Builder", () => {
  it("prepends UTF-8 BOM and preserves Thai text", () => {
    const csv = buildCsvWithBom(["ประเภท", "จำนวนเงิน"], [["รายรับ", "1500.00"]]);
    assert.ok(csv.startsWith("\uFEFF"));
    assert.equal(csv, "\uFEFFประเภท,จำนวนเงิน\r\nรายรับ,1500.00");
  });

  it("escapes commas, quotes, and newlines per RFC 4180", () => {
    const csv = buildCsvWithBom(
      ["หมายเหตุ"],
      [['เสื้อ "สีขาว", ไซส์ M\nรอบเช้า']]
    );
    assert.equal(
      csv,
      '\uFEFFหมายเหตุ\r\n"เสื้อ ""สีขาว"", ไซส์ M\nรอบเช้า"'
    );
  });
});
