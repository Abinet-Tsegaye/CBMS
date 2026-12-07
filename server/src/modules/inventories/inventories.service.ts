import { prisma } from "../../config/database.js";
import { AppError } from "../../shared/errors/index.js";

export interface CreateInventoryInput {
  code: string;
  name: string;
  location?: string | undefined;
}

export interface UpdateInventoryInput {
  code?: string | undefined;
  name?: string | undefined;
  location?: string | null | undefined;
}

function getPrismaCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    return (err as { code?: string }).code;
  }
  return undefined;
}

export async function listInventories() {
  return prisma.inventory.findMany({
    orderBy: [{ createdAt: "asc" }],
    include: {
      _count: {
        select: { units: true },
      },
    },
  });
}

export async function createInventory(input: CreateInventoryInput) {
  try {
    return await prisma.inventory.create({
      data: {
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        ...(input.location && input.location.trim()
          ? { location: input.location.trim() }
          : {}),
      },
      include: {
        _count: {
          select: { units: true },
        },
      },
    });
  } catch (err: unknown) {
    if (getPrismaCode(err) === "P2002") {
      throw new AppError(409, "CONFLICT", "An inventory with that code already exists");
    }
    throw err;
  }
}

export async function updateInventory(id: string, input: UpdateInventoryInput) {
  try {
    return await prisma.inventory.update({
      where: { id },
      data: {
        ...(input.code !== undefined ? { code: input.code.trim().toUpperCase() } : {}),
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.location !== undefined
          ? { location: input.location === null ? null : input.location.trim() || null }
          : {}),
      },
      include: {
        _count: {
          select: { units: true },
        },
      },
    });
  } catch (err: unknown) {
    const code = getPrismaCode(err);
    if (code === "P2025") {
      throw new AppError(404, "NOT_FOUND", "Inventory not found");
    }
    if (code === "P2002") {
      throw new AppError(409, "CONFLICT", "An inventory with that code already exists");
    }
    throw err;
  }
}

export async function deleteInventory(id: string) {
  try {
    await prisma.inventory.delete({
      where: { id },
    });
  } catch (err: unknown) {
    if (getPrismaCode(err) === "P2025") {
      throw new AppError(404, "NOT_FOUND", "Inventory not found");
    }
    throw err;
  }
}
