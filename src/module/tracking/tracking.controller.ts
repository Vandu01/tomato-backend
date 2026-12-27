import type { Response } from "express";
import type { AuthRequest } from "../../middleware/auth.middleware.js";

import prisma from "../../config/database.js";
import { subscribeToOrder } from "./tracking.service.js";

export const trackOrderController = async (
  req: AuthRequest,
  res: Response
) => {
  const orderId = req.params.orderId;
  const customerId = req.user?.userId;

  if (typeof orderId !== "string") {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  if (!customerId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      customerId,
    },
    include: {
      assignedRider: true,
      restaurant: true,
    },
  });

  if (!order) {
    return res.status(404).json({
      success: false,
      message: "Order not found",
    });
  }

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  res.flushHeaders();

  res.write(
    `event: connected\ndata: ${JSON.stringify({
      message: "Connected to live order tracking",
      orderId,
      status: order.status,
    })}\n\n`
  );

  // Send the current order information immediately.
  res.write(
    `event: order-update\ndata: ${JSON.stringify({
      orderId: order.id,
      status: order.status,
      assignedRiderId: order.assignedRiderId,
      riderLocation: order.assignedRider
        ? {
            latitude: order.assignedRider.latitude,
            longitude: order.assignedRider.longitude,
          }
        : null,
    })}\n\n`
  );

  const unsubscribe = subscribeToOrder(orderId, res);

  // Keep the connection alive.
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) {
      res.write(": heartbeat\n\n");
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
};