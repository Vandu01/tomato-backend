
import prisma from "../../config/database.js";
import redis from "../../config/redis.js";
import { AppError } from "../../utils/errors.js";
import { publishOrderUpdate } from "../tracking/tracking.service.js";

const RIDER_GEO_KEY = "tomato:riders:locations";

interface CreateRiderInput {
  userId: string;
}

interface UpdateRiderLocationInput {
  userId: string;
  latitude: number;
  longitude: number;
}

// Create Rider Profile
export const createRiderProfile = async (data: CreateRiderInput) => {
  const existingRider = await prisma.rider.findUnique({
    where: { userId: data.userId },
  });

  if (existingRider) {
    throw new AppError("Rider profile already exists", 409);
  }

  return prisma.rider.create({
    data: {
      userId: data.userId,
      capacity: 2,
      isOnline: false,
    },
  });
};

// Update Rider Online/Offline Status
export const updateRiderStatus = async (
  userId: string,
  isOnline: boolean
) => {
  const existingRider = await prisma.rider.findUnique({
    where: { userId },
  });

  if (!existingRider) {
    throw new AppError("Rider profile not found", 404);
  }

  const updatedRider = await prisma.rider.update({
    where: { userId },
    data: {
      isOnline,
      lastSeenAt: new Date(),
    },
  });

  if (isOnline) {
    if (
      existingRider.latitude !== null &&
      existingRider.longitude !== null
    ) {
      await redis.geoadd(
        RIDER_GEO_KEY,
        existingRider.longitude,
        existingRider.latitude,
        existingRider.id
      );
    }
  } else {
    await redis.zrem(RIDER_GEO_KEY, existingRider.id);
  }

  return updatedRider;
};

// Update Rider Location and Notify Customers
export const updateRiderLocation = async (
  data: UpdateRiderLocationInput
) => {
  const existingRider = await prisma.rider.findUnique({
    where: { userId: data.userId },
  });

  if (!existingRider) {
    throw new AppError("Rider profile not found", 404);
  }

  const updatedRider = await prisma.rider.update({
    where: { userId: data.userId },
    data: {
      latitude: data.latitude,
      longitude: data.longitude,
      lastSeenAt: new Date(),
    },
  });

  if (updatedRider.isOnline) {
    await redis.geoadd(
      RIDER_GEO_KEY,
      data.longitude,
      data.latitude,
      updatedRider.id
    );
  }

  const activeOrders = await prisma.order.findMany({
    where: {
      assignedRiderId: updatedRider.id,
      status: {
        in: ["ACCEPTED", "READY", "PICKED_UP"],
      },
    },
    select: {
      id: true,
    },
  });

  for (const order of activeOrders) {
    publishOrderUpdate(order.id, "rider-location", {
      orderId: order.id,
      riderId: updatedRider.id,
      latitude: updatedRider.latitude,
      longitude: updatedRider.longitude,
      lastSeenAt: updatedRider.lastSeenAt,
    });
  }

  return updatedRider;
};

// Get Pending Offers for an Authenticated Rider
export const getRiderOffers = async (
  userId: string,
  riderId: string
) => {
  const rider = await prisma.rider.findFirst({
    where: {
      id: riderId,
      userId,
    },
  });

  if (!rider) {
    throw new AppError(
      "Rider profile not found or unauthorized",
      404
    );
  }

  const offers = await prisma.dispatchOffer.findMany({
    where: {
      riderId: rider.id,
      status: "PENDING",
      expiresAt: {
        gt: new Date(),
      },
    },
    select: {
      id: true,
      orderId: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return offers.map((offer) => ({
    offer_id: offer.id,
    order_id: offer.orderId,
  }));
};

// Accept Dispatch Offer
export const acceptRiderOffer = async (
  userId: string,
  riderId: string,
  offerId: string
) => {
  type AcceptOfferResult = {
    offerId: string;
    orderId: string;
    riderId: string;
    offerStatus: "ACCEPTED";
    message: string;
  };

  type TransactionResult =
    | AcceptOfferResult
    | { expired: true };

  const isSerializationConflict = (error: unknown): boolean => {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    );
  };

  let result: TransactionResult | undefined;

  // Retry serialization conflicts up to 3 attempts.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      result = await prisma.$transaction(
        async (tx): Promise<TransactionResult> => {
          const rider = await tx.rider.findFirst({
            where: {
              id: riderId,
              userId,
            },
          });

          if (!rider) {
            throw new AppError(
              "Rider profile not found or unauthorized",
              404
            );
          }

          const offer = await tx.dispatchOffer.findUnique({
            where: { id: offerId },
          });

          if (!offer || offer.riderId !== rider.id) {
            throw new AppError(
              "Offer not found for this rider",
              404
            );
          }

          if (offer.status !== "PENDING") {
            throw new AppError(
              "This offer is no longer pending",
              409
            );
          }

          const now = new Date();

          // Expire the offer and commit the update.
          if (offer.expiresAt <= now) {
            const expiredOffer = await tx.dispatchOffer.updateMany({
              where: {
                id: offerId,
                riderId: rider.id,
                status: "PENDING",
                expiresAt: {
                  lte: now,
                },
              },
              data: {
                status: "EXPIRED",
                respondedAt: now,
              },
            });

            if (expiredOffer.count === 1) {
              return { expired: true };
            }

            throw new AppError(
              "This offer has already been accepted or expired",
              409
            );
          }

          if (!rider.isOnline) {
            throw new AppError(
              "You must be online to accept an offer",
              409
            );
          }

          // Check rider capacity.
          const activeOrders = await tx.order.count({
            where: {
              assignedRiderId: rider.id,
              status: {
                in: ["ACCEPTED", "READY", "PICKED_UP"],
              },
            },
          });

          if (activeOrders >= rider.capacity) {
            throw new AppError(
              "Rider capacity is full",
              409
            );
          }

          // Atomically assign the order.
          const assignedOrder = await tx.order.updateMany({
            where: {
              id: offer.orderId,
              status: "READY",
              assignedRiderId: null,
            },
            data: {
              assignedRiderId: rider.id,
            },
          });

          if (assignedOrder.count !== 1) {
            throw new AppError(
              "Order is no longer available for assignment",
              409
            );
          }

          // Accept only a pending, unexpired offer.
          const acceptedOffer = await tx.dispatchOffer.updateMany({
            where: {
              id: offerId,
              riderId: rider.id,
              status: "PENDING",
              expiresAt: {
                gt: now,
              },
            },
            data: {
              status: "ACCEPTED",
              respondedAt: now,
            },
          });

          if (acceptedOffer.count !== 1) {
            throw new AppError(
              "Offer has already been accepted or expired",
              409
            );
          }

          // Reject other pending offers for this order.
          await tx.dispatchOffer.updateMany({
            where: {
              orderId: offer.orderId,
              id: { not: offerId },
              status: "PENDING",
            },
            data: {
              status: "REJECTED",
              respondedAt: now,
            },
          });

          // Record rider assignment event.
          await tx.orderEvent.create({
            data: {
              orderId: offer.orderId,
              actorId: userId,
              type: "RIDER_ASSIGNED",
              metadata: {
                riderId: rider.id,
                offerId: offer.id,
              },
            },
          });

          return {
            offerId: offer.id,
            orderId: offer.orderId,
            riderId: rider.id,
            offerStatus: "ACCEPTED",
            message: "Order successfully assigned to rider",
          };
        },
        {
          isolationLevel: "Serializable",
        }
      );

      break;
    } catch (error) {
      if (isSerializationConflict(error) && attempt < 3) {
        console.log(
          `Retrying rider offer acceptance (attempt ${attempt + 1}/3)`
        );
        continue;
      }

      throw error;
    }
  }

  if (!result) {
    throw new AppError(
      "Unable to process rider offer",
      409
    );
  }

  if ("expired" in result) {
    throw new AppError(
      "This offer has expired",
      409
    );
  }

  // Notify customer after transaction commits.
  const order = await prisma.order.findUnique({
    where: { id: result.orderId },
    select: {
      id: true,
      status: true,
      assignedRiderId: true,
    },
  });

  if (order) {
    publishOrderUpdate(order.id, "order-update", {
      orderId: order.id,
      status: order.status,
      assignedRiderId: order.assignedRiderId,
      message: "A rider has been assigned to your order",
    });
  }

  return result;
};
