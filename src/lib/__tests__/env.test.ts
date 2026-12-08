import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getSupabaseUrl } from "../supabase/env";

describe("Supabase Env Helpers", () => {
  it("normalizes URL by stripping /rest/v1/ path and whitespace", () => {
    const prev = process.env.NEXT_PUBLIC_SUPABASE_URL;
    try {
      process.env.NEXT_PUBLIC_SUPABASE_URL =
        "  https://example.supabase.co/rest/v1/  ";
      assert.equal(getSupabaseUrl(), "https://example.supabase.co");
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = prev;
    }
  });

  it("throws when NEXT_PUBLIC_SUPABASE_URL is missing", () => {
    const prev = process.env.NEXT_PUBLIC_SUPABASE_URL;
    try {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      assert.throws(() => getSupabaseUrl(), /NEXT_PUBLIC_SUPABASE_URL/);
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = prev;
    }
  });
});
