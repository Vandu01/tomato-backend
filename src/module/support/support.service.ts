
import prisma from "../../config/database.js";
import { AppError } from "../../utils/errors.js";

type SupportRole = "CUSTOMER" | "ADMIN";

const MINUTE = 60 * 1000;

export const askOrderSupport = async (
  orderId: string,
  userId: string,
  role: SupportRole,
  question: string
) => {
  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      ...(role === "CUSTOMER" ? { customerId: userId } : {}),
    },
    include: {
      restaurant: {
        select: {
          id: true,
          name: true,
          latitude: true,
          longitude: true,
        },
      },
      assignedRider: {
        select: {
          id: true,
          isOnline: true,
          latitude: true,
          longitude: true,
          lastSeenAt: true,
        },
      },
      payment: true,
      events: {
        orderBy: {
          createdAt: "asc",
        },
      },
    },
  });

  if (!order) {
    throw new AppError("Order not found", 404);
  }

  const now = Date.now();

  const getEvent = (eventType: string) =>
    order.events.find((event) => event.type === eventType);

  const placedEvent = getEvent("ORDER_PLACED");
  const acceptedEvent = getEvent("ORDER_ACCEPTED");
  const readyEvent = getEvent("ORDER_READY");
  const assignedEvent = getEvent("RIDER_ASSIGNED");
  const pickedUpEvent = getEvent("ORDER_PICKED_UP");
  const deliveredEvent = getEvent("ORDER_DELIVERED");

  const minutesSince = (date: Date | null | undefined) => {
    if (!date) return 0;
    return Math.max(0, Math.floor((now - date.getTime()) / MINUTE));
  };

  const elapsedSince = (date: Date | null | undefined) =>
    minutesSince(date);

  let delayCategory = "NO_DELAY_DETECTED";
  let delayReason = "No significant delay has been detected.";
  let delayMinutes = 0;

  // Classify the current waiting stage using actual event timestamps.
  if (order.status === "PLACED") {
    if (order.payment?.status !== "SUCCEEDED") {
      delayCategory = "PAYMENT_PENDING";
      delayReason = "Payment has not been confirmed yet.";
      delayMinutes = elapsedSince(placedEvent?.createdAt);
    } else {
      delayCategory = "RESTAURANT_ACCEPTANCE_PENDING";
      delayReason = "The restaurant has not accepted the order yet.";
      delayMinutes = elapsedSince(placedEvent?.createdAt);
    }

    if (delayMinutes < 5 && delayCategory !== "PAYMENT_PENDING") {
      delayReason = "Your order has been placed and is waiting for restaurant confirmation.";
    }
  } else if (order.status === "ACCEPTED") {
    delayMinutes = elapsedSince(acceptedEvent?.createdAt);

    if (delayMinutes >= 10) {
      delayCategory = "RESTAURANT_PREPARATION_DELAY";
      delayReason = "The order is taking longer than expected at the restaurant.";
    } else {
      delayCategory = "ORDER_BEING_PREPARED";
      delayReason = "The restaurant has accepted your order and is preparing it.";
    }
  } else if (order.status === "READY") {
    if (!order.assignedRiderId) {
      delayMinutes = elapsedSince(readyEvent?.createdAt);

      if (delayMinutes >= 5) {
        delayCategory = "RIDER_ASSIGNMENT_DELAY";
        delayReason = "Your food is ready, but a rider has not been assigned yet.";
      } else {
        delayCategory = "WAITING_FOR_RIDER";
        delayReason = "Your food is ready and we are arranging a delivery rider.";
      }
    } else {
      delayMinutes = elapsedSince(assignedEvent?.createdAt);

      if (delayMinutes >= 10) {
        delayCategory = "RIDER_PICKUP_DELAY";
        delayReason = "A rider has been assigned, but pickup is taking longer than expected.";
      } else {
        delayCategory = "RIDER_ASSIGNED";
        delayReason = "A rider has been assigned and is expected to pick up your order.";
      }
    }
  } else if (order.status === "PICKED_UP") {
    delayMinutes = elapsedSince(pickedUpEvent?.createdAt);

    if (delayMinutes >= 20) {
      delayCategory = "DELIVERY_DELAY";
      delayReason = "Your order has been picked up, but delivery is taking longer than expected.";
    } else {
      delayCategory = "OUT_FOR_DELIVERY";
      delayReason = "Your order is on its way.";
    }
  } else if (order.status === "DELIVERED") {
    delayCategory = "DELIVERED";
    delayReason = "Your order has been delivered.";
    delayMinutes = elapsedSince(deliveredEvent?.createdAt);
  }

  const riderLocation =
    order.assignedRider &&
    order.assignedRider.latitude !== null &&
    order.assignedRider.longitude !== null
      ? {
          latitude: order.assignedRider.latitude,
          longitude: order.assignedRider.longitude,
          isOnline: order.assignedRider.isOnline,
          lastSeenAt: order.assignedRider.lastSeenAt,
        }
      : null;

  const normalizedQuestion = question.toLowerCase();

  const asksWhere =
    normalizedQuestion.includes("where") ||
    normalizedQuestion.includes("track") ||
    normalizedQuestion.includes("location") ||
    normalizedQuestion.includes("status");

  const asksWhyLate =
    normalizedQuestion.includes("late") ||
    normalizedQuestion.includes("delay") ||
    normalizedQuestion.includes("why");

  let answer: string;

  if (order.status === "DELIVERED") {
    answer = "Your order has already been delivered.";
  } else if (asksWhyLate) {
    answer = `${delayReason} Your order is currently ${order.status}.`;
  } else if (asksWhere) {
    if (order.status === "PICKED_UP") {
      answer = riderLocation
        ? "Your order has been picked up and is on its way. The latest available rider location is included below."
        : "Your order has been picked up and is on its way. A current rider location is not available.";
    } else if (order.status === "READY") {
      answer = order.assignedRiderId
        ? "Your food is ready and a rider has been assigned. Pickup is pending."
        : "Your food is ready and we are finding a delivery rider.";
    } else {
      answer = `Your order is currently ${order.status}. ${delayReason}`;
    }
  } else {
    answer = `Your order is currently ${order.status}. ${delayReason}`;
  }

  return {
    orderId: order.id,
    answer,
    order: {
      status: order.status,
      total: order.total.toString(),
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    },
    restaurant: order.restaurant,
    rider: order.assignedRider
      ? {
          id: order.assignedRider.id,
          isOnline: order.assignedRider.isOnline,
          location: riderLocation,
        }
      : null,
    payment: {
      status: order.payment?.status ?? "NOT_CREATED",
    },
    delayAnalysis: {
      category: delayCategory,
      reason: delayReason,
      minutesInCurrentStage: delayMinutes,
    },
    eventHistory: order.events.map((event) => ({
      type: event.type,
      createdAt: event.createdAt,
      metadata: event.metadata,
    })),
  };
};
