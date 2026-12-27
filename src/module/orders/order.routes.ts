
import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/role.middleware.js";
import { trackOrderController } from "../tracking/tracking.controller.js";

import {
  createOrderController,
  getOrderByIdController,
  getOrderStatusController,
  updateOrderStatusController,
  assignRiderToOrderController,
} from "./order.controller.js";

const router = Router();

// Create a new order (Customer only)
router.post(
  "/",
  authenticate,
  authorizeRoles("CUSTOMER"),
  createOrderController
);

// Assign rider to order (Restaurant only)
router.patch(
  "/:orderId/assign-rider",
  authenticate,
  authorizeRoles("RESTAURANT"),
  assignRiderToOrderController
);

// Live order tracking (Customer only)
router.get(
  "/:orderId/track",
  authenticate,
  authorizeRoles("CUSTOMER"),
  trackOrderController
);

// Update order status (Restaurant or Rider)
router.patch(
  "/:orderId/status",
  authenticate,
  authorizeRoles("RESTAURANT", "RIDER"),
  updateOrderStatusController
);

// Get order status and history (Customer only)
router.get(
  "/:orderId/status",
  authenticate,
  authorizeRoles("CUSTOMER"),
  getOrderStatusController
);

// Get complete order details (Customer only)
router.get(
  "/:orderId",
  authenticate,
  authorizeRoles("CUSTOMER"),
  getOrderByIdController
);

export default router;
