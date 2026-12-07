import { Router } from "express";
import { z } from "zod";
import {
  BloodGroup,
  BloodUnitStatus,
} from "../generated/prisma/enums.js";
import {
  createBloodUnit,
  deleteBloodUnit,
  getBloodUnitsSummary,
  listBloodUnits,
  updateBloodUnit,
} from "../modules/blood-units/bloodUnits.service.js";

const UNIT_CODE_REGEX = /^BU-\d{4}-\d{4}$/;

const unitCodeSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .pipe(
    z
      .string()
      .regex(
        UNIT_CODE_REGEX,
        "unitCode must match BU-YYYY-NNNN (for example, BU-2026-0002)"
      )
  );

const listQuerySchema = z.object({
  bloodGroup: z.nativeEnum(BloodGroup).optional(),
  status: z.nativeEnum(BloodUnitStatus).optional(),
  inventoryId: z.string().trim().min(1).optional(),
});

const summaryQuerySchema = z.object({
  inventoryId: z.string().trim().min(1).optional(),
  expiryDays: z.coerce.number().int().min(1).max(365).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(999).optional(),
});

const createBloodUnitSchema = z.object({
  unitCode: unitCodeSchema,
  bloodGroup: z.nativeEnum(BloodGroup),
  volumeMl: z.number().int().positive("volumeMl must be a positive integer"),
  expiresAt: z.coerce.date(),
  collectedAt: z.coerce.date().optional(),
  status: z.nativeEnum(BloodUnitStatus).optional(),
  inventoryId: z.string().trim().min(1).nullable().optional(),
});

const updateBloodUnitSchema = z
  .object({
    unitCode: unitCodeSchema.optional(),
    bloodGroup: z.nativeEnum(BloodGroup).optional(),
    volumeMl: z.number().int().positive("volumeMl must be a positive integer").optional(),
    expiresAt: z.coerce.date().optional(),
    collectedAt: z.coerce.date().optional(),
    status: z.nativeEnum(BloodUnitStatus).optional(),
    inventoryId: z.string().trim().min(1).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const bloodUnitsRouter = Router();

bloodUnitsRouter.get("/summary", async (req, res, next) => {
  try {
    const query = summaryQuerySchema.parse(req.query);
    const summary = await getBloodUnitsSummary(query);
    res.status(200).json({ data: summary });
  } catch (err) {
    next(err);
  }
});

bloodUnitsRouter.get("/", async (req, res, next) => {
  try {
    const query = listQuerySchema.parse(req.query);
    const units = await listBloodUnits(query);
    res.status(200).json({ data: units });
  } catch (err) {
    next(err);
  }
});

bloodUnitsRouter.post("/", async (req, res, next) => {
  try {
    const parsed = createBloodUnitSchema.parse(req.body);
    const created = await createBloodUnit(parsed);
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

bloodUnitsRouter.patch("/:id", async (req, res, next) => {
  try {
    const parsed = updateBloodUnitSchema.parse(req.body);
    const updated = await updateBloodUnit(req.params.id, parsed);
    res.status(200).json({ data: updated });
  } catch (err) {
    next(err);
  }
});

bloodUnitsRouter.delete("/:id", async (req, res, next) => {
  try {
    await deleteBloodUnit(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
