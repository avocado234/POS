import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isValidUsername,
  normalizeUsername,
  usernameToEmail,
} from "../auth/username";

describe("Username Auth Helpers", () => {
  it("normalizes whitespace and uppercase", () => {
    assert.equal(normalizeUsername("  Owner01  "), "owner01");
  });

  it("validates allowed username characters", () => {
    assert.equal(isValidUsername("owner"), true);
    assert.equal(isValidUsername("staff_1.pos"), true);
    assert.equal(isValidUsername("ab"), false);
    assert.equal(isValidUsername("admin@shop"), false);
    assert.equal(isValidUsername("พนักงาน"), false);
  });

  it("maps valid username to synthetic shop.local email", () => {
    assert.equal(usernameToEmail("Staff01"), "staff01@shop.local");
  });
});
