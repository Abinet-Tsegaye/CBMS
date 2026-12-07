import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { prisma } from "./config/database.js";
import { env } from "./config/env.js";
import { bloodUnitsRouter } from "./routes/bloodUnits.routes.js";
import { inventoriesRouter } from "./routes/inventories.routes.js";
import { errorHandler } from "./shared/middleware/errorHandler.js";
import { requestIdMiddleware } from "./shared/middleware/requestId.js";
import { logger } from "./shared/logger/index.js";

export const app = express();

app.use(requestIdMiddleware);
app.use(
  pinoHttp({
    logger,
    customSuccessMessage: (req, res) => `${req.method} ${req.url} -> ${res.statusCode}`,
    customErrorMessage: (req, res) => `${req.method} ${req.url} -> ${res.statusCode}`,
  })
);
app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));

app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "degraded", database: "disconnected" });
  }
});

app.use("/api/inventories", inventoriesRouter);
app.use("/api/blood-units", bloodUnitsRouter);

app.use(errorHandler);
