
import { Worker } from "bullmq";
import prisma from "../../config/database.js";
import { redisConnection } from "../../config/redis.js";

const RIDER_GEO_KEY = "tomato:riders:locations";

const SEARCH_RADIUS_KM = 5;
const OFFER_TIMEOUT_MS = 30 * 1000;
const RIDER_SILENCE_MS = 60 * 1000;

const wait = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const dispatchWorker = new Worker(
  "order-dispatch",
  async (job) => {
    const { orderId } = job.data as { orderId: string };

    console.log(`Starting dispatch for order: ${orderId}`);

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { restaurant: true },
    });

    if (!order) {
      console.log(`Order ${orderId} not found`);
      return;
    }

    if (order.status !== "READY" || order.assignedRiderId) {
      console.log(`Order ${orderId} is not available for dispatch`);
      return;
    }

    // Find nearby riders using Redis GEO
    const nearbyRiderIds = (await redisConnection.georadius(
      RIDER_GEO_KEY,
      order.restaurant.longitude,
      order.restaurant.latitude,
      SEARCH_RADIUS_KM,
      "km"
    )) as string[];

    if (nearbyRiderIds.length === 0) {
      console.log(`No nearby riders found for order ${orderId}`);
      return;
    }

    // Get eligible online riders
    const riders = await prisma.rider.findMany({
      where: {
        id: { in: nearbyRiderIds },
        isOnline: true,
        lastSeenAt: {
          gte: new Date(Date.now() - RIDER_SILENCE_MS),
        },
      },
    });

    // Keep Redis GEO nearest-first order
    const sortedRiders = nearbyRiderIds
      .map((id: string) =>
        riders.find((rider) => rider.id === id)
      )
      .filter(
        (rider): rider is (typeof riders)[number] =>
          Boolean(rider)
      );

    for (const rider of sortedRiders) {
      // Check whether order is still available
      const currentOrder = await prisma.order.findUnique({
        where: { id: orderId },
      });

      if (
        !currentOrder ||
        currentOrder.status !== "READY" ||
        currentOrder.assignedRiderId
      ) {
        console.log(`Dispatch stopped for order ${orderId}`);
        return;
      }

      // Check rider capacity
      const activeOrders = await prisma.order.count({
        where: {
          assignedRiderId: rider.id,
          status: {
            in: ["ACCEPTED", "READY", "PICKED_UP"],
          },
        },
      });

      if (activeOrders >= rider.capacity) {
        continue;
      }

      // Avoid duplicate offers
      const existingOffer = await prisma.dispatchOffer.findFirst({
        where: {
          orderId,
          riderId: rider.id,
        },
      });

      if (existingOffer) {
        continue;
      }

      // Create a 30-second offer
      const offer = await prisma.dispatchOffer.create({
        data: {
          orderId,
          riderId: rider.id,
          status: "PENDING",
          expiresAt: new Date(Date.now() + OFFER_TIMEOUT_MS),
        },
      });

      console.log(
        `Offer ${offer.id} created for rider ${rider.id}`
      );

      // Wait for rider response
      await wait(OFFER_TIMEOUT_MS);

      const updatedOffer = await prisma.dispatchOffer.findUnique({
        where: { id: offer.id },
      });

      if (!updatedOffer) {
        continue;
      }

      if (updatedOffer.status === "ACCEPTED") {
        console.log(
          `Rider ${rider.id} accepted order ${orderId}`
        );
        return;
      }

      // Expire unanswered offers
      if (updatedOffer.status === "PENDING") {
        await prisma.dispatchOffer.updateMany({
          where: {
            id: offer.id,
            status: "PENDING",
          },
          data: {
            status: "EXPIRED",
            respondedAt: new Date(),
          },
        });

        console.log(
          `Offer ${offer.id} expired. Trying next rider.`
        );
      }
    }

    console.log(`No rider accepted order ${orderId}`);
  },
  {
    connection: redisConnection,
    concurrency: 5,
  }
);

dispatchWorker.on("completed", (job) => {
  console.log(`Dispatch job completed: ${job.id}`);
});

dispatchWorker.on("failed", (job, error) => {
  console.error(`Dispatch job failed: ${job?.id}`, error);
});
