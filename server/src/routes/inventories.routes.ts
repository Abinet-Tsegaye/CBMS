import { Router } from "express";
import { z } from "zod";
import {
  createInventory,
  deleteInventory,
  listInventories,
  updateInventory,
} from "../modules/inventories/inventories.service.js";

const createInventorySchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "code must be at least 2 characters")
    .max(32)
    .transform((val) => val.toUpperCase()),
  name: z.string().trim().min(1, "name is required").max(120),
  location: z.string().trim().max(160).optional(),
});

const updateInventorySchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, "code must be at least 2 characters")
      .max(32)
      .transform((val) => val.toUpperCase())
      .optional(),
    name: z.string().trim().min(1, "name is required").max(120).optional(),
    location: z.string().trim().max(160).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const inventoriesRouter = Router();

inventoriesRouter.get("/", async (_req, res, next) => {
  try {
    const inventories = await listInventories();
    res.status(200).json({ data: inventories });
  } catch (err) {
    next(err);
  }
});

inventoriesRouter.post("/", async (req, res, next) => {
  try {
    const parsed = createInventorySchema.parse(req.body);
    const created = await createInventory(parsed);
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

inventoriesRouter.patch("/:id", async (req, res, next) => {
  try {
    const parsed = updateInventorySchema.parse(req.body);
    const updated = await updateInventory(req.params.id, parsed);
    res.status(200).json({ data: updated });
  } catch (err) {
    next(err);
  }
});

inventoriesRouter.delete("/:id", async (req, res, next) => {
  try {
    await deleteInventory(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
