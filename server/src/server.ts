import { config } from "dotenv";

config({ path: "../.env" });

async function start() {
  const { app } = await import("./app.js");
  const { prisma } = await import("./config/database.js");
  const { env } = await import("./config/env.js");
  const { logger } = await import("./shared/logger/index.js");

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, "CBMS API server started");
  });

  async function shutdown(signal: string) {
    logger.info({ signal }, "Shutting down server");
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

void start();