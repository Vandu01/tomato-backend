import { Redis } from "ioredis";
import { env } from "./env.js";

const redisConnection = new Redis({
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  maxRetriesPerRequest: null,
});

redisConnection.on("connect", () => {
  console.log("Redis connected successfully");
});

redisConnection.on("error", (error: Error) => {
  console.error("Redis connection error:", error);
});

export { redisConnection };
export default redisConnection;