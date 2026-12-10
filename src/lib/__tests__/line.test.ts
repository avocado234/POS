import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pushLineMessage } from "../line";

describe("line", () => {
  it("rejects empty token or targetId without calling fetch", async () => {
    let called = false;
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      called = true;
      return new Response("ok");
    }) as typeof fetch;

    try {
      const noToken = await pushLineMessage("  ", "U123", "hello");
      assert.equal(noToken.ok, false);
      const noTarget = await pushLineMessage("tok", "   ", "hello");
      assert.equal(noTarget.ok, false);
      assert.equal(called, false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("sends Bearer token, targetId, and truncates long messages over 4800 chars", async () => {
    let capturedAuth = "";
    let capturedBody: { to?: string; messages?: Array<{ text?: string }> } = {};
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (_input, init) => {
      const headers = init?.headers as Record<string, string>;
      capturedAuth = headers?.Authorization ?? "";
      capturedBody = JSON.parse(String(init?.body ?? "{}"));
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    try {
      const longText = "ก".repeat(5000);
      const res = await pushLineMessage("my-token", "U999", longText);
      assert.equal(res.ok, true);
      assert.equal(capturedAuth, "Bearer my-token");
      assert.equal(capturedBody.to, "U999");
      assert.equal(capturedBody.messages?.[0]?.text?.length, 4800);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("returns error details on non-OK HTTP responses and network failures", async () => {
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response("Invalid token", { status: 401 })) as typeof fetch;
      const httpErr = await pushLineMessage("bad", "U999", "hi");
      assert.equal(httpErr.ok, false);
      assert.ok(httpErr.error?.includes("401"));

      globalThis.fetch = (async () => {
        throw new Error("Network down");
      }) as typeof fetch;
      const netErr = await pushLineMessage("tok", "U999", "hi");
      assert.equal(netErr.ok, false);
      assert.ok(netErr.error?.includes("Network down"));
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
