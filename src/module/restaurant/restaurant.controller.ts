
import type { Response } from "express";
import { z } from "zod";

import type { AuthRequest } from "../../middleware/auth.middleware.js";
import { createRestaurant } from "./restaurant.service.js";

const createRestaurantSchema = z.object({
  name: z.string().min(2),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const createRestaurantController = async (
  req: AuthRequest,
  res: Response
) => {
  const validation = createRestaurantSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid restaurant data",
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

  const restaurant = await createRestaurant({
    ...validation.data,
    userId,
  });

  return res.status(201).json({
    success: true,
    message: "Restaurant registered successfully",
    data: restaurant,
  });
};
