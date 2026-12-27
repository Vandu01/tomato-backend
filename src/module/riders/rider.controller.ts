
import type { Response } from "express";
import type { AuthRequest } from "../../middleware/auth.middleware.js";

import {
  createRiderProfile,
  updateRiderStatus,
  updateRiderLocation,
  acceptRiderOffer,
  getRiderOffers,
} from "./rider.service.js";

// Create Rider Profile Controller
export const createRiderProfileController = async (
  req: AuthRequest,
  res: Response
) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const rider = await createRiderProfile({ userId });

  return res.status(201).json({
    success: true,
    message: "Rider profile created successfully",
    data: rider,
  });
};

// Update Rider Status Controller
export const updateRiderStatusController = async (
  req: AuthRequest,
  res: Response
) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const { isOnline } = req.body;

  if (typeof isOnline !== "boolean") {
    return res.status(400).json({
      success: false,
      message: "isOnline must be a boolean value",
    });
  }

  const rider = await updateRiderStatus(userId, isOnline);

  return res.status(200).json({
    success: true,
    message: isOnline
      ? "Rider is now online"
      : "Rider is now offline",
    data: rider,
  });
};

// Update Rider Location Controller
export const updateRiderLocationController = async (
  req: AuthRequest,
  res: Response
) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const { latitude, longitude } = req.body;

  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number"
  ) {
    return res.status(400).json({
      success: false,
      message: "Latitude and longitude must be numbers",
    });
  }

  if (
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid latitude or longitude values",
    });
  }

  const rider = await updateRiderLocation({
    userId,
    latitude,
    longitude,
  });

  return res.status(200).json({
    success: true,
    message: "Rider location updated successfully",
    data: rider,
  });
};

// Get Rider Offers Controller
export const getRiderOffersController = async (
  req: AuthRequest,
  res: Response
) => {
  const userId = req.user?.userId;
  const riderId = req.params.id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  if (typeof riderId !== "string") {
    return res.status(400).json({
      success: false,
      message: "Invalid rider ID",
    });
  }

  const offers = await getRiderOffers(userId, riderId);

  return res.status(200).json({
    offers,
  });
};

// Accept Rider Offer Controller
export const acceptRiderOfferController = async (
  req: AuthRequest,
  res: Response
) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const id = req.params.id;
  const offerId = req.params.offerId;

  if (typeof id !== "string" || typeof offerId !== "string") {
    return res.status(400).json({
      success: false,
      message: "Invalid rider ID or offer ID",
    });
  }

  const result = await acceptRiderOffer(userId, id, offerId);

  return res.status(200).json({
    success: true,
    message: "Offer accepted successfully",
    data: result,
  });
};
