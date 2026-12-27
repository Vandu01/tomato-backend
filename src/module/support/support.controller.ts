
import type { Response } from "express";
import { z } from "zod";

import type { AuthRequest } from "../../middleware/auth.middleware.js";
import { AppError } from "../../utils/errors.js";
import { askOrderSupport } from "./support.service.js";

const askSupportSchema = z.object({
  orderId: z.string().uuid(),
  question: z.string().trim().min(2).max(500),
});

export const askSupportController = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const validation = askSupportSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid support request",
        errors: validation.error.flatten(),
      });
    }

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const result = await askOrderSupport(
      validation.data.orderId,
      req.user.userId,
      req.user.role as "CUSTOMER" | "ADMIN",
      validation.data.question
    );

    return res.status(200).json({
      success: true,
      message: "Support response generated successfully",
      data: result,
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Support controller error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to process support request",
    });
  }
};
