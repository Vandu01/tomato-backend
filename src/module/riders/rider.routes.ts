
import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/role.middleware.js";

import {
  createRiderProfileController,
  updateRiderStatusController,
  updateRiderLocationController,
  getRiderOffersController,
  acceptRiderOfferController,
} from "./rider.controller.js";

const router = Router();

// Create Rider Profile
router.post(
  "/",
  authenticate,
  authorizeRoles("RIDER"),
  createRiderProfileController
);

// Update Rider Online/Offline Status
router.patch(
  "/status",
  authenticate,
  authorizeRoles("RIDER"),
  updateRiderStatusController
);

// Update Rider Location
router.patch(
  "/location",
  authenticate,
  authorizeRoles("RIDER"),
  updateRiderLocationController
);

// Get Rider Offers
router.get(
  "/:id/offers",
  authenticate,
  authorizeRoles("RIDER"),
  getRiderOffersController
);

// Accept Dispatch Offer
router.post(
  "/:id/offers/:offerId/accept",
  authenticate,
  authorizeRoles("RIDER"),
  acceptRiderOfferController
);

export default router;
