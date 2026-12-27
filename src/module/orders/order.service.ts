
import prisma from "../../config/database.js";
import { AppError } from "../../utils/errors.js";
import { publishOrderUpdate } from "../tracking/tracking.service.js";

interface CreateOrderInput {
  customerId: string;
  restaurantId: string;
  total: string;
  idempotencyKey: string;
}

type NextOrderStatus =
  | "ACCEPTED"
  | "READY"
  | "PICKED_UP"
  | "DELIVERED";

// Create Order
export const createOrder = async (data: CreateOrderInput) => {
  const restaurant = await prisma.restaurant.findUnique({
    where: {
      id: data.restaurantId,
    },
  });

  if (!restaurant) {
    throw new AppError("Restaurant not found", 404);
  }

  const existingOrder = await prisma.order.findUnique({
    where: {
      customerId_idempotencyKey: {
        customerId: data.customerId,
        idempotencyKey: data.idempotencyKey,
      },
    },
  });

  if (existingOrder) {
    return existingOrder;
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          customerId: data.customerId,
          restaurantId: data.restaurantId,
          total: data.total,
          idempotencyKey: data.idempotencyKey,
          status: "PLACED",
        },
      });

      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          actorId: data.customerId,
          type: "ORDER_PLACED",
          metadata: {
            restaurantId: data.restaurantId,
            total: data.total,
          },
        },
      });

      await tx.outboxEvent.create({
        data: {
          orderId: order.id,
          type: "ORDER_PLACED",
          payload: {
            orderId: order.id,
            restaurantId: data.restaurantId,
          },
        },
      });

      return order;
    });
  } catch (error: any) {
    if (error.code === "P2002") {
      const duplicateOrder = await prisma.order.findUnique({
        where: {
          customerId_idempotencyKey: {
            customerId: data.customerId,
            idempotencyKey: data.idempotencyKey,
          },
        },
      });

      if (duplicateOrder) {
        return duplicateOrder;
      }
    }

    throw error;
  }
};

// Get order details by order ID
export const getOrderById = async (
  orderId: string,
  customerId: string
) => {
  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      customerId,
    },
    include: {
      restaurant: true,
      payment: true,
      offers: true,
      events: true,
    },
  });

  if (!order) {
    throw new AppError("Order not found", 404);
  }

  return order;
};

// Get current order status and status history
export const getOrderStatus = async (
  orderId: string,
  customerId: string
) => {
  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      customerId,
    },
    select: {
      id: true,
      status: true,
      createdAt: true,
      updatedAt: true,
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

  return order;
};

// Update Order Status
export const updateOrderStatus = async (
  orderId: string,
  userId: string,
  role: "RESTAURANT" | "RIDER",
  nextStatus: NextOrderStatus
) => {
  const updatedOrder = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: {
        id: orderId,
      },
      include: {
        restaurant: true,
        assignedRider: true,
        payment: true,
      },
    });

    if (!order) {
      throw new AppError("Order not found", 404);
    }

    let expectedStatus: string;

    if (role === "RESTAURANT") {
      if (order.restaurant.userId !== userId) {
        throw new AppError(
          "You are not authorized to update this order",
          403
        );
      }

      if (nextStatus === "ACCEPTED") {
        // Payment must be successful before accepting an order.
        if (order.payment?.status !== "SUCCEEDED") {
          throw new AppError(
            "Order cannot be accepted before successful payment",
            409
          );
        }

        expectedStatus = "PLACED";
      } else if (nextStatus === "READY") {
        expectedStatus = "ACCEPTED";
      } else {
        throw new AppError(
          "Restaurant can only ACCEPT or mark an order READY",
          403
        );
      }
    } else {
      const rider = await tx.rider.findUnique({
        where: {
          userId,
        },
      });

      if (!rider) {
        throw new AppError("Rider profile not found", 404);
      }

      if (order.assignedRiderId !== rider.id) {
        throw new AppError(
          "This order is not assigned to you",
          403
        );
      }

      if (nextStatus === "PICKED_UP") {
        expectedStatus = "READY";
      } else if (nextStatus === "DELIVERED") {
        expectedStatus = "PICKED_UP";
      } else {
        throw new AppError(
          "Rider can only PICK UP or DELIVER an order",
          403
        );
      }
    }

    if (order.status !== expectedStatus) {
      throw new AppError(
        `Cannot change order status from ${order.status} to ${nextStatus}`,
        409
      );
    }

    const updatedCount = await tx.order.updateMany({
      where: {
        id: orderId,
        status: expectedStatus as any,
      },
      data: {
        status: nextStatus,
      },
    });

    if (updatedCount.count !== 1) {
      throw new AppError(
        "Order status was already changed. Please refresh and try again.",
        409
      );
    }

    await tx.orderEvent.create({
      data: {
        orderId,
        actorId: userId,
        type: `ORDER_${nextStatus}`,
        metadata: {
          previousStatus: expectedStatus,
          newStatus: nextStatus,
          updatedBy: role,
        },
      },
    });

    const result = await tx.order.findUnique({
      where: {
        id: orderId,
      },
    });

    if (!result) {
      throw new AppError("Order not found after update", 404);
    }

    return result;
  });

  // Publish only after the database transaction commits.
  publishOrderUpdate(orderId, "order-update", {
    orderId: updatedOrder.id,
    status: updatedOrder.status,
    assignedRiderId: updatedOrder.assignedRiderId,
  });

  return updatedOrder;
};

// Assign Rider to Order (Restaurant Owner Only)
export const assignRiderToOrder = async (
  orderId: string,
  riderId: string,
  userId: string
) => {
  const updatedOrder = await prisma.$transaction(async (tx) => {
    // 1. Find order and its restaurant
    const order = await tx.order.findUnique({
      where: {
        id: orderId,
      },
      include: {
        restaurant: true,
      },
    });

    if (!order) {
      throw new AppError("Order not found", 404);
    }

    // 2. Verify restaurant ownership
    if (order.restaurant.userId !== userId) {
      throw new AppError(
        "You are not authorized to assign a rider to this order",
        403
      );
    }

    // 3. Order must be READY
    if (order.status !== "READY") {
      throw new AppError(
        "Rider can only be assigned to READY orders",
        409
      );
    }

    // 4. Prevent duplicate assignment
    if (order.assignedRiderId) {
      throw new AppError(
        "A rider is already assigned to this order",
        409
      );
    }

    // 5. Find rider
    const rider = await tx.rider.findUnique({
      where: {
        id: riderId,
      },
    });

    if (!rider) {
      throw new AppError("Rider not found", 404);
    }

    // 6. Rider must be online
    if (!rider.isOnline) {
      throw new AppError(
        "Rider is currently offline",
        409
      );
    }

    // 7. Check rider's active order capacity
    const activeOrders = await tx.order.count({
      where: {
        assignedRiderId: riderId,
        status: {
          in: ["ACCEPTED", "READY", "PICKED_UP"],
        },
      },
    });

    if (activeOrders >= rider.capacity) {
      throw new AppError(
        "Rider has reached maximum order capacity",
        409
      );
    }

    // 8. Assign rider only if order is still READY and unassigned
    const assignmentResult = await tx.order.updateMany({
      where: {
        id: orderId,
        status: "READY",
        assignedRiderId: null,
      },
      data: {
        assignedRiderId: riderId,
      },
    });

    if (assignmentResult.count !== 1) {
      throw new AppError(
        "Order was already assigned or its status changed. Please refresh and try again.",
        409
      );
    }

    // 9. Record assignment history
    await tx.orderEvent.create({
      data: {
        orderId,
        actorId: userId,
        type: "RIDER_ASSIGNED",
        metadata: {
          riderId,
          assignedBy: userId,
        },
      },
    });

    // 10. Return updated order
    const result = await tx.order.findUnique({
      where: {
        id: orderId,
      },
    });

    if (!result) {
      throw new AppError("Order not found after rider assignment", 404);
    }

    return result;
  });

  // Notify customer after successful database commit.
  publishOrderUpdate(orderId, "order-update", {
    orderId: updatedOrder.id,
    status: updatedOrder.status,
    assignedRiderId: updatedOrder.assignedRiderId,
  });

  return updatedOrder;
};
