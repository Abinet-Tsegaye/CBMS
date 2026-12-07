export type BloodGroup =
  | "A_POS"
  | "A_NEG"
  | "B_POS"
  | "B_NEG"
  | "AB_POS"
  | "AB_NEG"
  | "O_POS"
  | "O_NEG";

export type BloodUnitStatus =
  | "AVAILABLE"
  | "RESERVED"
  | "ISSUED"
  | "EXPIRED"
  | "DISCARDED";

export interface InventorySummary {
  id: string;
  code: string;
  name: string;
}

export interface Inventory extends InventorySummary {
  location: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    units: number;
  };
}

export interface BloodUnit {
  id: string;
  unitCode: string;
  bloodGroup: BloodGroup;
  status: BloodUnitStatus;
  volumeMl: number;
  collectedAt: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  inventoryId: string | null;
  inventory?: InventorySummary | null;
}

export interface CreateInventoryPayload {
  code: string;
  name: string;
  location?: string;
}

export interface UpdateInventoryPayload {
  code?: string;
  name?: string;
  location?: string | null;
}

export interface CreateBloodUnitPayload {
  unitCode: string;
  bloodGroup: BloodGroup;
  volumeMl: number;
  expiresAt: string;
  status?: BloodUnitStatus;
  inventoryId?: string | null;
}

export interface UpdateBloodUnitPayload {
  unitCode?: string;
  bloodGroup?: BloodGroup;
  status?: BloodUnitStatus;
  volumeMl?: number;
  expiresAt?: string;
  inventoryId?: string | null;
}

export const UNIT_CODE_REGEX = /^BU-\d{4}-\d{4}$/;

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

async function parseError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as ApiErrorBody;
    return body.error?.message ?? `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}

export async function fetchInventories(): Promise<Inventory[]> {
  const res = await fetch(`${API_BASE}/api/inventories`);
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const json = (await res.json()) as { data: Inventory[] };
  return json.data;
}

export async function createInventory(
  payload: CreateInventoryPayload
): Promise<Inventory> {
  const res = await fetch(`${API_BASE}/api/inventories`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      code: payload.code.trim().toUpperCase(),
      name: payload.name.trim(),
      ...(payload.location?.trim() ? { location: payload.location.trim() } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const json = (await res.json()) as { data: Inventory };
  return json.data;
}

export async function updateInventory(
  id: string,
  payload: UpdateInventoryPayload
): Promise<Inventory> {
  const normalizedPayload: UpdateInventoryPayload = {
    ...payload,
    ...(payload.code !== undefined ? { code: payload.code.trim().toUpperCase() } : {}),
    ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
    ...(payload.location !== undefined
      ? { location: payload.location === null ? null : payload.location.trim() || null }
      : {}),
  };

  const res = await fetch(`${API_BASE}/api/inventories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(normalizedPayload),
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const json = (await res.json()) as { data: Inventory };
  return json.data;
}

export async function deleteInventory(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/inventories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
}

export async function fetchBloodUnits(filters?: {
  bloodGroup?: BloodGroup | "";
  status?: BloodUnitStatus | "";
  inventoryId?: string;
}): Promise<BloodUnit[]> {
  const params = new URLSearchParams();
  if (filters?.bloodGroup) params.set("bloodGroup", filters.bloodGroup);
  if (filters?.status) params.set("status", filters.status);
  if (filters?.inventoryId) params.set("inventoryId", filters.inventoryId);

  const qs = params.toString();
  const url = `${API_BASE}/api/blood-units${qs ? `?${qs}` : ""}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const json = (await res.json()) as { data: BloodUnit[] };
  return json.data;
}

export async function createBloodUnit(
  payload: CreateBloodUnitPayload
): Promise<BloodUnit> {
  const res = await fetch(`${API_BASE}/api/blood-units`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      unitCode: payload.unitCode.trim().toUpperCase(),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const json = (await res.json()) as { data: BloodUnit };
  return json.data;
}

export async function updateBloodUnit(
  id: string,
  payload: UpdateBloodUnitPayload
): Promise<BloodUnit> {
  const normalizedPayload: UpdateBloodUnitPayload = {
    ...payload,
    ...(payload.unitCode !== undefined
      ? { unitCode: payload.unitCode.trim().toUpperCase() }
      : {}),
  };

  const res = await fetch(`${API_BASE}/api/blood-units/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(normalizedPayload),
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const json = (await res.json()) as { data: BloodUnit };
  return json.data;
}

export async function deleteBloodUnit(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/blood-units/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
}
export interface BloodGroupSummaryItem {
bloodGroup: BloodGroup;
availableCount: number;
totalCount: number;
totalVolumeMl: number;
}

export interface BloodUnitsSummary {
inventoryId: string | null;
expiryDays: number;
lowStockThreshold?: number;
totalUnits: number;
totalVolumeMl: number;
expiringSoonCount: number;
expiredCount: number;
lowStockGroups?: BloodGroup[];
byBloodGroup: BloodGroupSummaryItem[];
}

export async function fetchBloodUnitsSummary(params?: {
inventoryId?: string;
expiryDays?: number;
lowStockThreshold?: number;
}): Promise<BloodUnitsSummary> {
const qs = new URLSearchParams();
if (params?.inventoryId) qs.set("inventoryId", params.inventoryId);
if (params?.expiryDays !== undefined) qs.set("expiryDays", String(params.expiryDays));
if (params?.lowStockThreshold !== undefined) {
qs.set("lowStockThreshold", String(params.lowStockThreshold));
}

const queryString = qs.toString();
const res = await fetch(
`${API_BASE}/api/blood-units/summary${queryString ? `?${queryString}` : ""}`
);
if (!res.ok) {
throw new Error(await parseError(res));
}
const json = (await res.json()) as { data: BloodUnitsSummary };
return json.data;
}
