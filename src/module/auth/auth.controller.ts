import type { Request, Response } from "express";
import { z } from "zod";

import { registerUser, loginUser } from "./auth.service.js";

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8),
  role: z.enum(["CUSTOMER", "RESTAURANT", "RIDER"])
});

const loginSchema = z.object({
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1)
});

export const register = async (req: Request, res: Response) => {
  const validation = registerSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid registration data",
      errors: validation.error.issues
    });
  }

  const user = await registerUser(validation.data);

  return res.status(201).json({
    success: true,
    message: "User registered successfully",
    data: user
  });
};

export const login = async (req: Request, res: Response) => {
  const validation = loginSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid login data",
      errors: validation.error.issues
    });
  }

  const result = await loginUser(
    validation.data.email,
    validation.data.password
  );

  return res.status(200).json({
    success: true,
    message: "Login successful",
    data: result
  });
};