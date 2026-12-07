import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  createBloodUnit,
  createInventory,
  deleteBloodUnit,
  deleteInventory,
  fetchBloodUnits,
  fetchBloodUnitsSummary,
  fetchInventories,
  UNIT_CODE_REGEX,
  updateBloodUnit,
  updateInventory,
  type BloodGroup,
  type BloodUnit,
  type BloodUnitStatus,
  type BloodUnitsSummary,
  type Inventory,
} from "./api/bloodUnits";

const BLOOD_GROUPS: BloodGroup[] = [
  "O_POS",
  "O_NEG",
  "A_POS",
  "A_NEG",
  "B_POS",
  "B_NEG",
  "AB_POS",
  "AB_NEG",
];

const BLOOD_STATUSES: BloodUnitStatus[] = [
  "AVAILABLE",
  "RESERVED",
  "ISSUED",
  "EXPIRED",
  "DISCARDED",
];

type ExpiryFilter = "" | "EXPIRING_SOON" | "EXPIRED";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function toDatetimeLocalValue(date: Date): string {
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function addDaysFromNow(days: number): string {
  const next = new Date();
  next.setDate(next.getDate() + days);
  return toDatetimeLocalValue(next);
}

function getExpiryAlert(unit: BloodUnit, nowMs: number): "EXPIRED" | "EXPIRING_SOON" | null {
  const expMs = new Date(unit.expiresAt).getTime();
  if (Number.isNaN(expMs)) return null;
  if (expMs <= nowMs) return "EXPIRED";
  if (unit.status === "AVAILABLE" && expMs - nowMs <= SEVEN_DAYS_MS) {
    return "EXPIRING_SOON";
  }
  return null;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(",") || safe.includes('"') || safe.includes("\n")) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

interface InventoryEditDraft {
  code: string;
  name: string;
  location: string;
}

interface EditDraft {
  unitCode: string;
  bloodGroup: BloodGroup;
  status: BloodUnitStatus;
  volumeMl: string;
  expiresAt: string;
  inventoryId: string;
}

export function App() {
  const [inventories, setInventories] = useState<Inventory[]>([]);
  const [selectedInventoryId, setSelectedInventoryId] = useState<string>("");

  const [invCode, setInvCode] = useState<string>("");
  const [invName, setInvName] = useState<string>("");
  const [invLocation, setInvLocation] = useState<string>("");
  const [creatingInv, setCreatingInv] = useState<boolean>(false);
  const [invError, setInvError] = useState<string | null>(null);

  const [editingInvId, setEditingInvId] = useState<string | null>(null);
  const [invDraft, setInvDraft] = useState<InventoryEditDraft | null>(null);
  const [busyInvId, setBusyInvId] = useState<string | null>(null);

  const [units, setUnits] = useState<BloodUnit[]>([]);
  const [summary, setSummary] = useState<BloodUnitsSummary | null>(null);
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(3);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [filterGroup, setFilterGroup] = useState<BloodGroup | "">("");
  const [filterStatus, setFilterStatus] = useState<BloodUnitStatus | "">("");

  const [unitCode, setUnitCode] = useState<string>("");
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>("O_POS");
  const [volumeMl, setVolumeMl] = useState<string>("450");
  const [expiresAt, setExpiresAt] = useState<string>(() => addDaysFromNow(42));
  const [formInventoryId, setFormInventoryId] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadInventories = useCallback(async () => {
    try {
      const list = await fetchInventories();
      setInventories(list);
    } catch (err) {
      setInvError(err instanceof Error ? err.message : "Failed to load inventories");
    }
  }, []);

  const loadUnitsAndSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, summaryData] = await Promise.all([
        fetchBloodUnits({
          bloodGroup: filterGroup,
          status: filterStatus,
          inventoryId: selectedInventoryId || undefined,
        }),
        fetchBloodUnitsSummary({
          inventoryId: selectedInventoryId || undefined,
          expiryDays: 7,
          lowStockThreshold,
        }),
      ]);
      setUnits(data);
      setSummary(summaryData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load blood units");
    } finally {
      setLoading(false);
    }
  }, [filterGroup, filterStatus, selectedInventoryId, lowStockThreshold]);

  useEffect(() => {
    void loadInventories();
  }, [loadInventories]);

  useEffect(() => {
    void loadUnitsAndSummary();
  }, [loadUnitsAndSummary]);

  const nowMs = Date.now();

  const visibleUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return units.filter((u) => {
      if (expiryFilter) {
        const alert = getExpiryAlert(u, nowMs);
        if (alert !== expiryFilter) return false;
      }
      if (!q) return true;
      const invLabel = u.inventory ? `${u.inventory.code} ${u.inventory.name}` : "unassigned";
      return (
        u.unitCode.toLowerCase().includes(q) ||
        u.bloodGroup.toLowerCase().includes(q) ||
        u.status.toLowerCase().includes(q) ||
        invLabel.toLowerCase().includes(q)
      );
    });
  }, [units, searchQuery, expiryFilter, nowMs]);

  function handleExportCsv() {
    const headers = [
      "unitCode",
      "inventoryCode",
      "inventoryName",
      "bloodGroup",
      "status",
      "volumeMl",
      "expiresAt",
    ];
    const lines = [
      headers.join(","),
      ...visibleUnits.map((u) =>
        [
          escapeCsvCell(u.unitCode),
          escapeCsvCell(u.inventory?.code ?? ""),
          escapeCsvCell(u.inventory?.name ?? "Unassigned"),
          escapeCsvCell(u.bloodGroup),
          escapeCsvCell(u.status),
          escapeCsvCell(u.volumeMl),
          escapeCsvCell(u.expiresAt),
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cbms-blood-units-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCreateInventory(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setInvError(null);
    setCreatingInv(true);
    try {
      const created = await createInventory({
        code: invCode,
        name: invName,
        location: invLocation,
      });
      setInvCode("");
      setInvName("");
      setInvLocation("");
      setSelectedInventoryId(created.id);
      setFormInventoryId(created.id);
      await loadInventories();
    } catch (err) {
      setInvError(err instanceof Error ? err.message : "Failed to create inventory");
    } finally {
      setCreatingInv(false);
    }
  }

  function startEditInventory(inv: Inventory) {
    setInvError(null);
    setEditingInvId(inv.id);
    setInvDraft({
      code: inv.code,
      name: inv.name,
      location: inv.location ?? "",
    });
  }

  function cancelEditInventory() {
    setEditingInvId(null);
    setInvDraft(null);
    setInvError(null);
  }

  async function handleSaveInventory(id: string) {
    if (!invDraft) return;
    setInvError(null);
    if (invDraft.code.trim().length < 2) {
      setInvError("Inventory code must be at least 2 characters.");
      return;
    }
    if (!invDraft.name.trim()) {
      setInvError("Inventory name is required.");
      return;
    }

    setBusyInvId(id);
    try {
      await updateInventory(id, {
        code: invDraft.code.trim().toUpperCase(),
        name: invDraft.name.trim(),
        location: invDraft.location.trim() ? invDraft.location.trim() : null,
      });
      setEditingInvId(null);
      setInvDraft(null);
      await Promise.all([loadInventories(), loadUnitsAndSummary()]);
    } catch (err) {
      setInvError(err instanceof Error ? err.message : "Failed to update inventory");
    } finally {
      setBusyInvId(null);
    }
  }

  async function handleDeleteInventory(inv: Inventory) {
    setInvError(null);
    setBusyInvId(inv.id);
    try {
      await deleteInventory(inv.id);
      if (editingInvId === inv.id) {
        setEditingInvId(null);
        setInvDraft(null);
      }
      if (selectedInventoryId === inv.id) {
        setSelectedInventoryId("");
      }
      if (formInventoryId === inv.id) {
        setFormInventoryId("");
      }
      await Promise.all([loadInventories(), loadUnitsAndSummary()]);
    } catch (err) {
      setInvError(err instanceof Error ? err.message : "Failed to delete inventory");
    } finally {
      setBusyInvId(null);
    }
  }

  function applyExpiryPreset(days: number) {
    setExpiresAt(addDaysFromNow(days));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const normalizedCode = unitCode.trim().toUpperCase();
    if (!UNIT_CODE_REGEX.test(normalizedCode)) {
      setFormError("Unit Code must match BU-YYYY-NNNN (for example, BU-2026-0002).");
      return;
    }

    setSubmitting(true);
    try {
      await createBloodUnit({
        unitCode: normalizedCode,
        bloodGroup,
        volumeMl: Number(volumeMl),
        expiresAt: new Date(expiresAt).toISOString(),
        inventoryId: formInventoryId || null,
      });
      setUnitCode("");
      await Promise.all([loadUnitsAndSummary(), loadInventories()]);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to register blood unit"
      );
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(unit: BloodUnit) {
    setRowError(null);
    setEditingId(unit.id);
    setEditDraft({
      unitCode: unit.unitCode,
      bloodGroup: unit.bloodGroup,
      status: unit.status,
      volumeMl: String(unit.volumeMl),
      expiresAt: toDatetimeLocalValue(new Date(unit.expiresAt)),
      inventoryId: unit.inventoryId ?? "",
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setEditDraft(null);
    setRowError(null);
  }

  async function handleQuickStatus(unit: BloodUnit, nextStatus: BloodUnitStatus) {
    setRowError(null);
    setBusyId(unit.id);
    try {
      await updateBloodUnit(unit.id, { status: nextStatus });
      await Promise.all([loadUnitsAndSummary(), loadInventories()]);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : "Failed to update unit status");
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickTransfer(unit: BloodUnit, targetInventoryId: string) {
    if ((unit.inventoryId ?? "") === targetInventoryId) return;
    setRowError(null);
    setBusyId(unit.id);
    try {
      await updateBloodUnit(unit.id, {
        inventoryId: targetInventoryId || null,
      });
      await Promise.all([loadUnitsAndSummary(), loadInventories()]);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : "Failed to transfer blood unit");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveEdit(id: string) {
    if (!editDraft) return;
    setRowError(null);

    const normalizedCode = editDraft.unitCode.trim().toUpperCase();
    if (!UNIT_CODE_REGEX.test(normalizedCode)) {
      setRowError("Unit Code must match BU-YYYY-NNNN (for example, BU-2026-0002).");
      return;
    }

    const parsedVolume = Number(editDraft.volumeMl);
    if (!Number.isFinite(parsedVolume) || parsedVolume < 1) {
      setRowError("Volume must be at least 1 mL.");
      return;
    }

    setBusyId(id);
    try {
      await updateBloodUnit(id, {
        unitCode: normalizedCode,
        bloodGroup: editDraft.bloodGroup,
        status: editDraft.status,
        volumeMl: parsedVolume,
        expiresAt: new Date(editDraft.expiresAt).toISOString(),
        inventoryId: editDraft.inventoryId || null,
      });
      setEditingId(null);
      setEditDraft(null);
      await Promise.all([loadUnitsAndSummary(), loadInventories()]);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : "Failed to update blood unit");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(unit: BloodUnit) {
    setRowError(null);
    setBusyId(unit.id);
    try {
      await deleteBloodUnit(unit.id);
      if (editingId === unit.id) {
        setEditingId(null);
        setEditDraft(null);
      }
      await Promise.all([loadUnitsAndSummary(), loadInventories()]);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : "Failed to delete blood unit");
    } finally {
      setBusyId(null);
    }
  }

  const groupMap = new Map(
    (summary?.byBloodGroup ?? []).map((item) => [item.bloodGroup, item])
  );
  const lowStockGroups = BLOOD_GROUPS.filter((bg) => {
    const count = groupMap.get(bg)?.availableCount ?? 0;
    return count < lowStockThreshold;
  });

  return (
    <main style={{ maxWidth: 1180, margin: "2rem auto", padding: "0 1rem", fontFamily: "system-ui, sans-serif" }}>
      <h1>City Blood Management System (CBMS)</h1>
      <p style={{ color: "#555" }}>Multi-Inventory Blood Unit Management</p>

      <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: "1rem", marginBottom: "1.5rem" }}>
        <h2 style={{ marginTop: 0 }}>Create Inventory / Blood Bank</h2>
        <form onSubmit={handleCreateInventory} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.75rem", alignItems: "end" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            Code
            <input
              type="text"
              required
              placeholder="INV-CENTRAL"
              value={invCode}
              onChange={(e) => setInvCode(e.target.value)}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            Name
            <input
              type="text"
              required
              placeholder="City Central Blood Bank"
              value={invName}
              onChange={(e) => setInvName(e.target.value)}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            Location
            <input
              type="text"
              placeholder="Downtown Medical Center"
              value={invLocation}
              onChange={(e) => setInvLocation(e.target.value)}
            />
          </label>

          <button type="submit" disabled={creatingInv} style={{ padding: "0.5rem 1rem", cursor: "pointer" }}>
            {creatingInv ? "Creating..." : "Create Inventory"}
          </button>
        </form>
        {invError && (
          <p role="alert" style={{ color: "#b91c1c", marginTop: "0.75rem", marginBottom: 0 }}>
            {invError}
          </p>
        )}

        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "1rem" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid #ddd", textAlign: "left" }}>
              <th style={{ padding: "0.5rem" }}>Code</th>
              <th style={{ padding: "0.5rem" }}>Name</th>
              <th style={{ padding: "0.5rem" }}>Location</th>
              <th style={{ padding: "0.5rem" }}>Units</th>
              <th style={{ padding: "0.5rem" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {inventories.map((inv) => {
              const isEditingInv = editingInvId === inv.id && invDraft !== null;
              const isBusyInv = busyInvId === inv.id;
              return (
                <tr key={inv.id} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: "0.5rem" }}>
                    {isEditingInv ? (
                      <input
                        type="text"
                        value={invDraft.code}
                        onChange={(e) => setInvDraft({ ...invDraft, code: e.target.value })}
                      />
                    ) : (
                      inv.code
                    )}
                  </td>
                  <td style={{ padding: "0.5rem" }}>
                    {isEditingInv ? (
                      <input
                        type="text"
                        value={invDraft.name}
                        onChange={(e) => setInvDraft({ ...invDraft, name: e.target.value })}
                      />
                    ) : (
                      inv.name
                    )}
                  </td>
                  <td style={{ padding: "0.5rem" }}>
                    {isEditingInv ? (
                      <input
                        type="text"
                        value={invDraft.location}
                        onChange={(e) => setInvDraft({ ...invDraft, location: e.target.value })}
                      />
                    ) : (
                      inv.location ?? "—"
                    )}
                  </td>
                  <td style={{ padding: "0.5rem" }}>{inv._count?.units ?? 0}</td>
                  <td style={{ padding: "0.5rem", display: "flex", gap: "0.4rem" }}>
                    {isEditingInv ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusyInv}
                          onClick={() => void handleSaveInventory(inv.id)}
                        >
                          {isBusyInv ? "Saving..." : "Save"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusyInv}
                          onClick={cancelEditInventory}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isBusyInv}
                          onClick={() => startEditInventory(inv)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isBusyInv}
                          onClick={() => void handleDeleteInventory(inv)}
                        >
                          {isBusyInv ? "Deleting..." : "Delete"}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {inventories.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: "0.75rem", color: "#666" }}>
                  No inventories created yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: "1rem", marginBottom: "1.5rem" }}>
        <h2 style={{ marginTop: 0 }}>Register Blood Unit</h2>
        <form onSubmit={handleSubmit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "0.75rem", alignItems: "end" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            Inventory
            <select
              value={formInventoryId}
              onChange={(e) => setFormInventoryId(e.target.value)}
            >
              <option value="">Unassigned / Default</option>
              {inventories.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.code} — {inv.name}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            Unit Code (BU-YYYY-NNNN)
            <input
              type="text"
              required
              pattern="BU-[0-9]{4}-[0-9]{4}"
              title="Use format BU-YYYY-NNNN, such as BU-2026-0002"
              placeholder="BU-2026-0002"
              value={unitCode}
              onChange={(e) => setUnitCode(e.target.value)}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            Blood Group
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            Volume (mL)
            <input
              type="number"
              required
              min={1}
              value={volumeMl}
              onChange={(e) => setVolumeMl(e.target.value)}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            Expires At
            <input
              type="datetime-local"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </label>

          <button type="submit" disabled={submitting} style={{ padding: "0.5rem 1rem", cursor: "pointer" }}>
            {submitting ? "Saving..." : "Add Unit"}
          </button>
        </form>

        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.875rem", color: "#555" }}>Quick expiration:</span>
          <button type="button" onClick={() => applyExpiryPreset(35)}>
            +35 Days
          </button>
          <button type="button" onClick={() => applyExpiryPreset(42)}>
            +42 Days
          </button>
          <button type="button" onClick={() => applyExpiryPreset(365)}>
            +1 Year
          </button>
        </div>

        {formError && (
          <p role="alert" style={{ color: "#b91c1c", marginTop: "0.75rem", marginBottom: 0 }}>
            {formError}
          </p>
        )}
      </section>

      <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: "1rem", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.75rem" }}>
          <h2 style={{ margin: 0, marginRight: "auto" }}>Stock & Expiry Snapshot</h2>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.9rem" }}>
            Min Available Alert:
            <input
              type="number"
              min={0}
              max={999}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(Math.max(0, Number(e.target.value) || 0))}
              style={{ width: 64 }}
            />
          </label>
          <span style={{ fontSize: "0.9rem" }}>Total Units: <strong>{summary?.totalUnits ?? 0}</strong></span>
          <span style={{ fontSize: "0.9rem" }}>Total Volume: <strong>{summary?.totalVolumeMl ?? 0} mL</strong></span>
          <span style={{ fontSize: "0.9rem", color: "#b45309" }}>
            Expiring Soon (7d or less Available): <strong>{summary?.expiringSoonCount ?? 0}</strong>
          </span>
          <span style={{ fontSize: "0.9rem", color: "#b91c1c" }}>
            Expired: <strong>{summary?.expiredCount ?? 0}</strong>
          </span>
        </div>

        {lowStockGroups.length > 0 && (
          <p style={{ margin: "0 0 0.75rem", color: "#b45309", fontSize: "0.9rem" }}>
            Low stock (fewer than {lowStockThreshold} available): <strong>{lowStockGroups.join(", ")}</strong>
          </p>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "0.5rem" }}>
          {BLOOD_GROUPS.map((bg) => {
            const stats = groupMap.get(bg) ?? {
              availableCount: 0,
              totalCount: 0,
              totalVolumeMl: 0,
            };
            const isLow = stats.availableCount < lowStockThreshold;
            const isSelected = filterGroup === bg;
            return (
              <button
                type="button"
                key={bg}
                onClick={() => setFilterGroup(isSelected ? "" : bg)}
                style={{
                  textAlign: "left",
                  border: isSelected
                    ? "2px solid #111827"
                    : isLow
                      ? "1px solid #d97706"
                      : "1px solid #e5e7eb",
                  borderRadius: 6,
                  padding: "0.5rem 0.65rem",
                  background: isLow ? "#fffbeb" : "#ffffff",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontWeight: 700 }}>{bg}</div>
                <div style={{ fontSize: "0.85rem" }}>Available: {stats.availableCount}</div>
                <div style={{ fontSize: "0.8rem", color: "#555" }}>{stats.totalVolumeMl} mL</div>
                {isLow && (
                  <div style={{ fontSize: "0.75rem", color: "#b45309", fontWeight: 700, marginTop: 2 }}>
                    [LOW STOCK]
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1rem", alignItems: "center", flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, marginRight: "auto" }}>Inventory ({visibleUnits.length})</h2>
          <input
            type="search"
            aria-label="Search blood units"
            placeholder="Search code, group, status, inventory..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ minWidth: 210 }}
          />
          <select
            aria-label="Filter by inventory"
            value={selectedInventoryId}
            onChange={(e) => setSelectedInventoryId(e.target.value)}
          >
            <option value="">All Inventories</option>
            {inventories.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.code} — {inv.name} ({inv._count?.units ?? 0})
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by blood group"
            value={filterGroup}
            onChange={(e) => setFilterGroup(e.target.value as BloodGroup | "")}
          >
            <option value="">All Blood Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as BloodUnitStatus | "")}
          >
            <option value="">All Statuses</option>
            {BLOOD_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by expiry alert"
            value={expiryFilter}
            onChange={(e) => setExpiryFilter(e.target.value as ExpiryFilter)}
          >
            <option value="">All Expiry States</option>
            <option value="EXPIRING_SOON">Expiring Soon</option>
            <option value="EXPIRED">Expired</option>
          </select>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={visibleUnits.length === 0}
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void Promise.all([loadUnitsAndSummary(), loadInventories()])}
          >
            Refresh
          </button>
        </div>

        {loading && <p>Loading blood units...</p>}
        {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
        {rowError && <p role="alert" style={{ color: "#b91c1c" }}>{rowError}</p>}

        {!loading && !error && (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid #ddd", textAlign: "left" }}>
                <th style={{ padding: "0.5rem" }}>Unit Code</th>
                <th style={{ padding: "0.5rem" }}>Inventory</th>
                <th style={{ padding: "0.5rem" }}>Blood Group</th>
                <th style={{ padding: "0.5rem" }}>Status</th>
                <th style={{ padding: "0.5rem" }}>Volume (mL)</th>
                <th style={{ padding: "0.5rem" }}>Expires At</th>
                <th style={{ padding: "0.5rem" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleUnits.map((u) => {
                const isEditing = editingId === u.id && editDraft !== null;
                const isBusy = busyId === u.id;
                const expiryAlert = getExpiryAlert(u, nowMs);
                return (
                  <tr key={u.id} style={{ borderBottom: "1px solid #eee" }}>
                    <td style={{ padding: "0.5rem" }}>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editDraft.unitCode}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, unitCode: e.target.value })
                          }
                        />
                      ) : (
                        u.unitCode
                      )}
                    </td>
                    <td style={{ padding: "0.5rem" }}>
                      {isEditing ? (
                        <select
                          value={editDraft.inventoryId}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              inventoryId: e.target.value,
                            })
                          }
                        >
                          <option value="">Unassigned / Default</option>
                          {inventories.map((inv) => (
                            <option key={inv.id} value={inv.id}>
                              {inv.code}
                            </option>
                          ))}
                        </select>
                      ) : u.inventory ? (
                        `${u.inventory.code} — ${u.inventory.name}`
                      ) : (
                        "Unassigned"
                      )}
                    </td>
                    <td style={{ padding: "0.5rem" }}>
                      {isEditing ? (
                        <select
                          value={editDraft.bloodGroup}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              bloodGroup: e.target.value as BloodGroup,
                            })
                          }
                        >
                          {BLOOD_GROUPS.map((bg) => (
                            <option key={bg} value={bg}>
                              {bg}
                            </option>
                          ))}
                        </select>
                      ) : (
                        u.bloodGroup
                      )}
                    </td>
                    <td style={{ padding: "0.5rem" }}>
                      {isEditing ? (
                        <select
                          value={editDraft.status}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              status: e.target.value as BloodUnitStatus,
                            })
                          }
                        >
                          {BLOOD_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      ) : (
                        u.status
                      )}
                    </td>
                    <td style={{ padding: "0.5rem" }}>
                      {isEditing ? (
                        <input
                          type="number"
                          min={1}
                          value={editDraft.volumeMl}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, volumeMl: e.target.value })
                          }
                        />
                      ) : (
                        u.volumeMl
                      )}
                    </td>
                    <td style={{ padding: "0.5rem" }}>
                      {isEditing ? (
                        <input
                          type="datetime-local"
                          value={editDraft.expiresAt}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, expiresAt: e.target.value })
                          }
                        />
                      ) : (
                        <>
                          <span>{new Date(u.expiresAt).toLocaleString()}</span>
                          {expiryAlert === "EXPIRING_SOON" && (
                            <span style={{ marginLeft: "0.4rem", color: "#b45309", fontWeight: 600 }}>
                              [EXPIRING SOON]
                            </span>
                          )}
                          {expiryAlert === "EXPIRED" && (
                            <span style={{ marginLeft: "0.4rem", color: "#b91c1c", fontWeight: 600 }}>
                              [EXPIRED]
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td style={{ padding: "0.5rem", display: "flex", gap: "0.4rem", flexWrap: "wrap", alignItems: "center" }}>
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveEdit(u.id)}
                          >
                            {isBusy ? "Saving..." : "Save"}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={cancelEdit}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <select
                            aria-label={`Transfer ${u.unitCode} to inventory`}
                            disabled={isBusy}
                            value={u.inventoryId ?? ""}
                            onChange={(e) => void handleQuickTransfer(u, e.target.value)}
                          >
                            <option value="">Transfer: Unassigned</option>
                            {inventories.map((inv) => (
                              <option key={inv.id} value={inv.id}>
                                Transfer: {inv.code}
                              </option>
                            ))}
                          </select>
                          {u.status === "AVAILABLE" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickStatus(u, "RESERVED")}
                            >
                              Reserve
                            </button>
                          )}
                          {u.status === "RESERVED" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickStatus(u, "ISSUED")}
                            >
                              Issue
                            </button>
                          )}
                          {u.status !== "EXPIRED" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickStatus(u, "EXPIRED")}
                            >
                              Expire
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => startEdit(u)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(u)}
                          >
                            {isBusy ? "Deleting..." : "Delete"}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
              {visibleUnits.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ padding: "0.75rem", color: "#666" }}>
                    No blood units match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}

export default App;
