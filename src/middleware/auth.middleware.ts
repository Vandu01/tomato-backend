
import type { Request, Response, NextFunction } from "express";
import type { UserRole } from "@prisma/client";
import jwt from "jsonwebtoken";

import { env } from "../config/env.js";

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    role: UserRole;
  };
}

const validRoles: UserRole[] = [
  "CUSTOMER",
  "RESTAURANT",
  "RIDER",
  "ADMIN"
];

export const authenticate = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required"
      });
    }

    const token = authHeader.split(" ")[1];

    // Verify JWT token
    const decoded = jwt.verify(
      token,
      env.JWT_SECRET
    ) as jwt.JwtPayload;

    // Validate token payload
    if (
      typeof decoded.userId !== "string" ||
      !validRoles.includes(decoded.role as UserRole)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token"
      });
    }

    // Attach user information to request
    req.user = {
      userId: decoded.userId,
      role: decoded.role as UserRole
    };

    next();

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token"
    });
  }
};