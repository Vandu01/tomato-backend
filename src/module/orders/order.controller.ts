
import type { Response } from "express";
import { z } from "zod";

import type { AuthRequest } from "../../middleware/auth.middleware.js";

import {
  createOrder,
  getOrderById,
  getOrderStatus,
  updateOrderStatus,
  assignRiderToOrder,
} from "./order.service.js";

// Create Order Validation
const createOrderSchema = z.object({
  restaurantId: z.string().uuid(),
  total: z.string().regex(/^\d+(\.\d{1,2})?$/),
});

// Update Status Validation
const updateOrderStatusSchema = z.object({
  status: z.enum([
    "ACCEPTED",
    "READY",
    "PICKED_UP",
    "DELIVERED",
  ]),
});

// Assign Rider Validation
const assignRiderSchema = z.object({
  riderId: z.string().uuid(),
});

// Create Order Controller
export const createOrderController = async (
  req: AuthRequest,
  res: Response
) => {
  const validation = createOrderSchema.safeParse(req.body ?? {});

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid order data",
      errors: validation.error.issues,
    });
  }

  const idempotencyKey = req.headers["idempotency-key"];

  if (
    typeof idempotencyKey !== "string" ||
    idempotencyKey.trim().length === 0
  ) {
    return res.status(400).json({
      success: false,
      message: "Idempotency-Key header is required",
    });
  }

  const customerId = req.user?.userId;

  if (!customerId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const order = await createOrder({
    customerId,
    restaurantId: validation.data.restaurantId,
    total: validation.data.total,
    idempotencyKey: idempotencyKey.trim(),
  });

  return res.status(201).json({
    success: true,
    message: "Order created successfully",
    data: order,
  });
};

// Get Order Details Controller
export const getOrderByIdController = async (
  req: AuthRequest,
  res: Response
) => {
  const orderId = req.params.orderId;

  if (typeof orderId !== "string") {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  const customerId = req.user?.userId;

  if (!customerId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const order = await getOrderById(orderId, customerId);

  return res.status(200).json({
    success: true,
    message: "Order fetched successfully",
    data: order,
  });
};

// Get Order Status and History Controller
export const getOrderStatusController = async (
  req: AuthRequest,
  res: Response
) => {
  const orderId = req.params.orderId;

  if (typeof orderId !== "string") {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  const customerId = req.user?.userId;

  if (!customerId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const order = await getOrderStatus(orderId, customerId);

  return res.status(200).json({
    success: true,
    message: "Order status fetched successfully",
    data: order,
  });
};

// Update Order Status Controller
export const updateOrderStatusController = async (
  req: AuthRequest,
  res: Response
) => {
  const orderId = req.params.orderId;

  if (typeof orderId !== "string") {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  const validation = updateOrderStatusSchema.safeParse(
    req.body ?? {}
  );

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid order status",
      errors: validation.error.issues,
    });
  }

  const userId = req.user?.userId;
  const role = req.user?.role;

  if (!userId || !role) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  if (role !== "RESTAURANT" && role !== "RIDER") {
    return res.status(403).json({
      success: false,
      message: "You are not authorized to update order status",
    });
  }

  const order = await updateOrderStatus(
    orderId,
    userId,
    role,
    validation.data.status
  );

  return res.status(200).json({
    success: true,
    message: `Order status updated to ${validation.data.status}`,
    data: order,
  });
};

// Assign Rider to Order Controller
export const assignRiderToOrderController = async (
  req: AuthRequest,
  res: Response
) => {
  const orderId = req.params.orderId;

  if (typeof orderId !== "string") {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  const validation = assignRiderSchema.safeParse(
    req.body ?? {}
  );

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid rider data",
      errors: validation.error.issues,
    });
  }

  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const order = await assignRiderToOrder(
    orderId,
    validation.data.riderId,
    userId
  );

  return res.status(200).json({
    success: true,
    message: "Rider assigned successfully",
    data: order,
  });
};
