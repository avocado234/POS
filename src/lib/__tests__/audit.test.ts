import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { filterAuditLogs, getAuditActionMeta } from "../audit";
import type { AuditLog } from "@/types/database";

const logs: AuditLog[] = [
  {
    id: "1",
    actor_id: "u1",
    actor_name: "น้องฟ้า",
    actor_role: "staff",
    action: "sale_discount",
    summary: "ลดราคาท้ายบิล INV-001 −฿50",
    metadata: {},
    created_at: "2026-12-10T10:00:00Z",
  },
  {
    id: "2",
    actor_id: "u1",
    actor_name: "น้องฟ้า",
    actor_role: "staff",
    action: "stock_audit",
    summary: "เช็คสต็อก เสื้อยืด (M) 10 → 8 (-2)",
    metadata: {},
    created_at: "2026-12-10T09:00:00Z",
  },
  {
    id: "3",
    actor_id: "u2",
    actor_name: "พี่เมย์",
    actor_role: "owner",
    action: "sale_void",
    summary: "ยกเลิกบิล INV-002 (฿350)",
    metadata: {},
    created_at: "2026-12-10T08:00:00Z",
  },
];

describe("audit", () => {
  it("maps known audit actions to Thai labels and groups", () => {
    assert.deepEqual(getAuditActionMeta("sale_void"), {
      label: "ยกเลิกบิล",
      group: "sales",
      tone: "red",
    });
    assert.equal(getAuditActionMeta("stock_audit").group, "stock");
    assert.equal(getAuditActionMeta("account_create").group, "admin");
  });

  it("filters audit logs by group, actor, and search query", () => {
    assert.equal(
      filterAuditLogs(logs, { group: "sales", actorName: "all", query: "" }).length,
      2
    );
    assert.equal(
      filterAuditLogs(logs, { group: "all", actorName: "พี่เมย์", query: "" }).length,
      1
    );
    const searched = filterAuditLogs(logs, {
      group: "stock",
      actorName: "น้องฟ้า",
      query: "เสื้อยืด",
    });
    assert.equal(searched.length, 1);
    assert.equal(searched[0]?.id, "2");
  });
});
