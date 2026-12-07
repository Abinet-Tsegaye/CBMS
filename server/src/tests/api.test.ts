import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

const API_BASE = process.env.API_URL ?? "http://localhost:4000";

interface ApiResponse<T> {
  data: T;
}

interface InventoryRecord {
  id: string;
  code: string;
  name: string;
  location: string | null;
}

interface BloodUnitRecord {
  id: string;
  unitCode: string;
  bloodGroup: string;
  status: string;
  volumeMl: number;
  expiresAt: string;
  inventoryId: string | null;
}

interface BloodGroupSummaryItem {
  bloodGroup: string;
  availableCount: number;
  totalCount: number;
  totalVolumeMl: number;
}

interface BloodUnitsSummary {
  inventoryId: string | null;
  expiryDays: number;
  lowStockThreshold: number;
  totalUnits: number;
  totalVolumeMl: number;
  expiringSoonCount: number;
  expiredCount: number;
  lowStockGroups: string[];
  byBloodGroup: BloodGroupSummaryItem[];
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  const body = (text ? JSON.parse(text) : null) as T;
  return { status: res.status, body };
}

describe("CBMS API integration", () => {
  let createdInventoryId: string | null = null;
  let createdUnitId: string | null = null;

  after(async () => {
    if (createdUnitId) {
      await fetch(`${API_BASE}/api/blood-units/${encodeURIComponent(createdUnitId)}`, {
        method: "DELETE",
      });
    }
    if (createdInventoryId) {
      await fetch(`${API_BASE}/api/inventories/${encodeURIComponent(createdInventoryId)}`, {
        method: "DELETE",
      });
    }
  });

  it("checks /health endpoint", async () => {
    const res = await fetch(`${API_BASE}/health`);
    assert.equal(res.status, 200);
    const json = (await res.json()) as { status: string; database: string };
    assert.equal(json.status, "ok");
    assert.equal(json.database, "connected");
  });

  it("rejects invalid unitCode format with 400", async () => {
    const futureExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { status } = await requestJson<unknown>("/api/blood-units", {
      method: "POST",
      body: JSON.stringify({
        unitCode: "BAD-CODE",
        bloodGroup: "O_POS",
        volumeMl: 450,
        expiresAt: futureExpiry,
      }),
    });
    assert.equal(status, 400);
  });

  it("returns 404 when updating or deleting non-existent IDs", async () => {
    const missingId = "nonexistent-id-check-999999";

    const patchUnit = await requestJson<unknown>(
      `/api/blood-units/${encodeURIComponent(missingId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ volumeMl: 450 }),
      }
    );
    assert.equal(patchUnit.status, 404);

    const deleteUnit = await requestJson<unknown>(
      `/api/blood-units/${encodeURIComponent(missingId)}`,
      { method: "DELETE" }
    );
    assert.equal(deleteUnit.status, 404);

    const patchInv = await requestJson<unknown>(
      `/api/inventories/${encodeURIComponent(missingId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ name: "Missing Inventory" }),
      }
    );
    assert.equal(patchInv.status, 404);

    const deleteInv = await requestJson<unknown>(
      `/api/inventories/${encodeURIComponent(missingId)}`,
      { method: "DELETE" }
    );
    assert.equal(deleteInv.status, 404);
  });

  it("returns summary counts, volumes, expiry metrics, low stock groups, and 8 blood groups", async () => {
    const suffix = String(Date.now()).slice(-4);
    const invCode = `SUM${suffix}`;
    const unitCode = `BU-2026-${suffix}`;
    const soonExpiry = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

    const invRes = await requestJson<ApiResponse<InventoryRecord>>("/api/inventories", {
      method: "POST",
      body: JSON.stringify({
        code: invCode,
        name: "Summary Test Blood Bank",
      }),
    });
    assert.equal(invRes.status, 201);
    const invId = invRes.body.data.id;

    const unitRes = await requestJson<ApiResponse<BloodUnitRecord>>("/api/blood-units", {
      method: "POST",
      body: JSON.stringify({
        unitCode,
        bloodGroup: "O_NEG",
        volumeMl: 450,
        expiresAt: soonExpiry,
        status: "AVAILABLE",
        inventoryId: invId,
      }),
    });
    assert.equal(unitRes.status, 201);
    const unitId = unitRes.body.data.id;

    try {
      const summaryRes = await requestJson<ApiResponse<BloodUnitsSummary>>(
        `/api/blood-units/summary?inventoryId=${encodeURIComponent(invId)}&expiryDays=7&lowStockThreshold=2`
      );
      assert.equal(summaryRes.status, 200);

      const s = summaryRes.body.data;
      assert.equal(s.inventoryId, invId);
      assert.equal(s.expiryDays, 7);
      assert.equal(s.lowStockThreshold, 2);
      assert.equal(s.totalUnits, 1);
      assert.equal(s.totalVolumeMl, 450);
      assert.equal(s.expiringSoonCount, 1);
      assert.equal(s.expiredCount, 0);
      assert.equal(s.lowStockGroups.length, 8);
      assert.ok(s.lowStockGroups.includes("O_NEG"));
      assert.equal(s.byBloodGroup.length, 8);

      const oNeg = s.byBloodGroup.find((g) => g.bloodGroup === "O_NEG");
      assert.ok(oNeg);
      assert.equal(oNeg.availableCount, 1);
      assert.equal(oNeg.totalCount, 1);
      assert.equal(oNeg.totalVolumeMl, 450);
    } finally {
      await fetch(`${API_BASE}/api/blood-units/${encodeURIComponent(unitId)}`, {
        method: "DELETE",
      });
      await fetch(`${API_BASE}/api/inventories/${encodeURIComponent(invId)}`, {
        method: "DELETE",
      });
    }
  });

  it("creates, updates, filters, detects conflicts, and deletes while keeping linked unit as unassigned", async () => {
    const suffix = String(Date.now()).slice(-4);
    const invCode = `TEST${suffix}`;
    const unitCode = `BU-2026-${suffix}`;
    const futureExpiry = new Date(Date.now() + 42 * 24 * 60 * 60 * 1000).toISOString();

    const invCreate = await requestJson<ApiResponse<InventoryRecord>>("/api/inventories", {
      method: "POST",
      body: JSON.stringify({
        code: invCode,
        name: "Test Blood Bank",
        location: "Test Wing",
      }),
    });
    assert.equal(invCreate.status, 201);
    createdInventoryId = invCreate.body.data.id;
    assert.equal(invCreate.body.data.code, invCode);

    const invConflict = await requestJson<unknown>("/api/inventories", {
      method: "POST",
      body: JSON.stringify({
        code: invCode,
        name: "Duplicate Code Blood Bank",
      }),
    });
    assert.equal(invConflict.status, 409);

    const invPatch = await requestJson<ApiResponse<InventoryRecord>>(
      `/api/inventories/${encodeURIComponent(createdInventoryId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ name: "Updated Test Blood Bank" }),
      }
    );
    assert.equal(invPatch.status, 200);
    assert.equal(invPatch.body.data.name, "Updated Test Blood Bank");

    const unitCreate = await requestJson<ApiResponse<BloodUnitRecord>>("/api/blood-units", {
      method: "POST",
      body: JSON.stringify({
        unitCode,
        bloodGroup: "A_NEG",
        volumeMl: 450,
        expiresAt: futureExpiry,
        inventoryId: createdInventoryId,
      }),
    });
    assert.equal(unitCreate.status, 201);
    createdUnitId = unitCreate.body.data.id;
    assert.equal(unitCreate.body.data.inventoryId, createdInventoryId);

    const unitConflict = await requestJson<unknown>("/api/blood-units", {
      method: "POST",
      body: JSON.stringify({
        unitCode,
        bloodGroup: "A_NEG",
        volumeMl: 450,
        expiresAt: futureExpiry,
      }),
    });
    assert.equal(unitConflict.status, 409);

    const unitPatch = await requestJson<ApiResponse<BloodUnitRecord>>(
      `/api/blood-units/${encodeURIComponent(createdUnitId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status: "RESERVED", volumeMl: 400 }),
      }
    );
    assert.equal(unitPatch.status, 200);
    assert.equal(unitPatch.body.data.status, "RESERVED");
    assert.equal(unitPatch.body.data.volumeMl, 400);

    const filteredUnits = await requestJson<ApiResponse<BloodUnitRecord[]>>(
      `/api/blood-units?inventoryId=${encodeURIComponent(createdInventoryId)}&bloodGroup=A_NEG&status=RESERVED`
    );
    assert.equal(filteredUnits.status, 200);
    assert.equal(filteredUnits.body.data.length, 1);
    assert.equal(filteredUnits.body.data[0]?.id, createdUnitId);

    const invDelete = await requestJson<null>(
      `/api/inventories/${encodeURIComponent(createdInventoryId)}`,
      { method: "DELETE" }
    );
    assert.equal(invDelete.status, 204);
    createdInventoryId = null;

    const unitsAfterInvDelete = await requestJson<ApiResponse<BloodUnitRecord[]>>(
      `/api/blood-units?bloodGroup=A_NEG`
    );
    assert.equal(unitsAfterInvDelete.status, 200);
    const foundUnit = unitsAfterInvDelete.body.data.find((u) => u.id === createdUnitId);
    assert.ok(foundUnit, "Blood unit should still exist after deleting inventory");
    assert.equal(foundUnit.inventoryId, null);

    const unitDelete = await requestJson<null>(
      `/api/blood-units/${encodeURIComponent(createdUnitId)}`,
      { method: "DELETE" }
    );
    assert.equal(unitDelete.status, 204);
    createdUnitId = null;
  });
});
