import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  crc16Ccitt,
  generatePromptPayPayload,
  isValidPromptPayId,
} from "../promptpay";

describe("PromptPay QR Payload", () => {
  it("generates a valid payload for a 10-digit Thai phone number without amount", () => {
    const payload = generatePromptPayPayload("081-234-5678");
    assert.ok(payload.startsWith("000201010211"));
    assert.ok(payload.includes("0016A00000067701011101130066812345678"));
    assert.ok(payload.includes("5303764"));
    assert.ok(payload.includes("5802TH"));
    const bodyWithoutCrc = payload.slice(0, -4);
    assert.equal(payload.slice(-4), crc16Ccitt(bodyWithoutCrc));
  });

  it("embeds exact amount and switches point-of-initiation to 12 when amount > 0", () => {
    const payload = generatePromptPayPayload("0812345678", 299.5);
    assert.ok(payload.startsWith("000201010212"));
    assert.ok(payload.includes("5406299.50"));
    const bodyWithoutCrc = payload.slice(0, -4);
    assert.equal(payload.slice(-4), crc16Ccitt(bodyWithoutCrc));
  });

  it("supports 13-digit national/tax ID using sub-tag 02", () => {
    const payload = generatePromptPayPayload("1234567890123", 100);
    assert.ok(payload.includes("02131234567890123"));
    assert.ok(payload.includes("5406100.00"));
  });

  it("validates PromptPay IDs accurately", () => {
    assert.equal(isValidPromptPayId("0812345678"), true);
    assert.equal(isValidPromptPayId("1234567890123"), true);
    assert.equal(isValidPromptPayId("12345"), false);
  });
});
