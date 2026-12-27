import { Queue } from "bullmq";
import { redisConnection } from "../config/redis.js";

export const dispatchQueue = new Queue(
  "order-dispatch",
  {
    connection: redisConnection
  }
);

export async function enqueueDispatch(orderId: string) {
  await dispatchQueue.add(
    "dispatch-order",
    { orderId },
    {
      jobId: `dispatch-${orderId}`,
      attempts: 5,
      backoff: {
        type: "exponential",
        delay: 1000
      },
      removeOnComplete: 1000,
      removeOnFail: 5000
    }
  );
}