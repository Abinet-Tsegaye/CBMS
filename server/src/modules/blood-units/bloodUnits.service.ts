import { prisma } from "../../config/database.js";
import {
  BloodGroup,
  type BloodUnitStatus,
} from "../../generated/prisma/enums.js";
import { AppError } from "../../shared/errors/index.js";

export interface CreateBloodUnitInput {
  unitCode: string;
  bloodGroup: BloodGroup;
  volumeMl: number;
  expiresAt: Date;
  collectedAt?: Date | undefined;
  status?: BloodUnitStatus | undefined;
  inventoryId?: string | null | undefined;
}

export interface UpdateBloodUnitInput {
  unitCode?: string | undefined;
  bloodGroup?: BloodGroup | undefined;
  volumeMl?: number | undefined;
  expiresAt?: Date | undefined;
  collectedAt?: Date | undefined;
  status?: BloodUnitStatus | undefined;
  inventoryId?: string | null | undefined;
}

export interface ListBloodUnitsFilter {
  bloodGroup?: BloodGroup | undefined;
  status?: BloodUnitStatus | undefined;
  inventoryId?: string | undefined;
}

export interface BloodUnitsSummaryFilter {
  inventoryId?: string | undefined;
  expiryDays?: number | undefined;
  lowStockThreshold?: number | undefined;
}

function getPrismaCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    return (err as { code?: string }).code;
  }
  return undefined;
}

export async function listBloodUnits(filter: ListBloodUnitsFilter = {}) {
  return prisma.bloodUnit.findMany({
    where: {
      ...(filter.bloodGroup ? { bloodGroup: filter.bloodGroup } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.inventoryId ? { inventoryId: filter.inventoryId } : {}),
    },
    include: {
      inventory: {
        select: { id: true, code: true, name: true },
      },
    },
    orderBy: [{ expiresAt: "asc" }, { createdAt: "desc" }],
  });
}

export async function getBloodUnitsSummary(filter: BloodUnitsSummaryFilter = {}) {
  const expiryDays = filter.expiryDays ?? 7;
  const lowStockThreshold = filter.lowStockThreshold ?? 3;
  const now = new Date();
  const expiryCutoff = new Date(now.getTime() + expiryDays * 24 * 60 * 60 * 1000);

  const units = await prisma.bloodUnit.findMany({
    where: {
      ...(filter.inventoryId ? { inventoryId: filter.inventoryId } : {}),
    },
    select: {
      bloodGroup: true,
      status: true,
      volumeMl: true,
      expiresAt: true,
    },
  });

  const groups: Record<
    BloodGroup,
    { availableCount: number; totalCount: number; totalVolumeMl: number }
  > = {
    A_POS: { availableCount: 0, totalCount: 0, totalVolumeMl: 0 },
    A_NEG: { availableCount: 0, totalCount: 0, totalVolumeMl: 0 },
    B_POS: { availableCount: 0, totalCount: 0, totalVolumeMl: 0 },
    B_NEG: { availableCount: 0, totalCount: 0, totalVolumeMl: 0 },
    AB_POS: { availableCount: 0, totalCount: 0, totalVolumeMl: 0 },
    AB_NEG: { availableCount: 0, totalCount: 0, totalVolumeMl: 0 },
    O_POS: { availableCount: 0, totalCount: 0, totalVolumeMl: 0 },
    O_NEG: { availableCount: 0, totalCount: 0, totalVolumeMl: 0 },
  };

  let totalVolumeMl = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;

  for (const unit of units) {
    totalVolumeMl += unit.volumeMl;
    const g = groups[unit.bloodGroup];
    g.totalCount += 1;
    g.totalVolumeMl += unit.volumeMl;
    if (unit.status === "AVAILABLE") {
      g.availableCount += 1;
    }

    if (unit.expiresAt.getTime() <= now.getTime()) {
      expiredCount += 1;
    } else if (
      unit.status === "AVAILABLE" &&
      unit.expiresAt.getTime() <= expiryCutoff.getTime()
    ) {
      expiringSoonCount += 1;
    }
  }

  const byBloodGroup = Object.values(BloodGroup).map((bloodGroup) => ({
    bloodGroup,
    ...groups[bloodGroup],
  }));

  const lowStockGroups = byBloodGroup
    .filter((item) => item.availableCount < lowStockThreshold)
    .map((item) => item.bloodGroup);

  return {
    inventoryId: filter.inventoryId ?? null,
    expiryDays,
    lowStockThreshold,
    totalUnits: units.length,
    totalVolumeMl,
    expiringSoonCount,
    expiredCount,
    lowStockGroups,
    byBloodGroup,
  };
}

export async function createBloodUnit(input: CreateBloodUnitInput) {
  try {
    return await prisma.bloodUnit.create({
      data: {
        unitCode: input.unitCode.trim().toUpperCase(),
        bloodGroup: input.bloodGroup,
        volumeMl: input.volumeMl,
        expiresAt: input.expiresAt,
        ...(input.collectedAt ? { collectedAt: input.collectedAt } : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.inventoryId !== undefined ? { inventoryId: input.inventoryId } : {}),
      },
      include: {
        inventory: {
          select: { id: true, code: true, name: true },
        },
      },
    });
  } catch (err: unknown) {
    const code = getPrismaCode(err);
    if (code === "P2002") {
      throw new AppError(409, "CONFLICT", "A blood unit with that unitCode already exists");
    }
    if (code === "P2003") {
      throw new AppError(400, "BAD_REQUEST", "Referenced inventoryId does not exist");
    }
    throw err;
  }
}

export async function updateBloodUnit(id: string, input: UpdateBloodUnitInput) {
  try {
    return await prisma.bloodUnit.update({
      where: { id },
      data: {
        ...(input.unitCode !== undefined
          ? { unitCode: input.unitCode.trim().toUpperCase() }
          : {}),
        ...(input.bloodGroup !== undefined ? { bloodGroup: input.bloodGroup } : {}),
        ...(input.volumeMl !== undefined ? { volumeMl: input.volumeMl } : {}),
        ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
        ...(input.collectedAt !== undefined ? { collectedAt: input.collectedAt } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.inventoryId !== undefined ? { inventoryId: input.inventoryId } : {}),
      },
      include: {
        inventory: {
          select: { id: true, code: true, name: true },
        },
      },
    });
  } catch (err: unknown) {
    const code = getPrismaCode(err);
    if (code === "P2025") {
      throw new AppError(404, "NOT_FOUND", "Blood unit not found");
    }
    if (code === "P2002") {
      throw new AppError(409, "CONFLICT", "A blood unit with that unitCode already exists");
    }
    if (code === "P2003") {
      throw new AppError(400, "BAD_REQUEST", "Referenced inventoryId does not exist");
    }
    throw err;
  }
}

export async function deleteBloodUnit(id: string) {
  try {
    await prisma.bloodUnit.delete({
      where: { id },
    });
  } catch (err: unknown) {
    if (getPrismaCode(err) === "P2025") {
      throw new AppError(404, "NOT_FOUND", "Blood unit not found");
    }
    throw err;
  }
}
