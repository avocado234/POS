import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GET } from "@/app/api/cron/daily-line-summary/route";

describe("cron/daily-line-summary", () => {
  it("returns 401 when CRON_SECRET is unset or Authorization header is invalid", async () => {
    const prevSecret = process.env.CRON_SECRET;
    try {
      delete process.env.CRON_SECRET;
      const resUnset = await GET(
        new Request("http://localhost/api/cron/daily-line-summary", {
          headers: { authorization: "Bearer anything" },
        })
      );
      assert.equal(resUnset.status, 401);

      process.env.CRON_SECRET = "super-secret-cron";
      const resMissing = await GET(
        new Request("http://localhost/api/cron/daily-line-summary")
      );
      assert.equal(resMissing.status, 401);

      const resWrong = await GET(
        new Request("http://localhost/api/cron/daily-line-summary", {
          headers: { authorization: "Bearer wrong-token" },
        })
      );
      assert.equal(resWrong.status, 401);
    } finally {
      if (prevSecret === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prevSecret;
    }
  });
});
