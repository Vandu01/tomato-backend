
import app from "./app.js";
import prisma from "./config/database.js";
import redis from "./config/redis.js";
import { dispatchWorker } from "./module/dispatch/dispatch.worker.js";
import { env } from "./config/env.js";

const startServer = async () => {
  try {
    // Connect to PostgreSQL
    await prisma.$connect();
    console.log("PostgreSQL connected successfully");

    // Check Redis connection
    await redis.ping();
    console.log("Redis connected successfully");

    // Start Express server
    const server = app.listen(env.PORT, () => {
      console.log(`Tomato server running on port ${env.PORT}`);
      console.log(`Health: http://localhost:${env.PORT}/health`);
    });

    const shutdown = async () => {
      console.log("Shutting down server...");

      server.close(async () => {
        await dispatchWorker.close();
        await prisma.$disconnect();
        await redis.quit();
        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);

  } catch (error) {
    console.error("Failed to start Tomato server:", error);

    await prisma.$disconnect();
    redis.disconnect();

    process.exit(1);
  }
};

startServer();
