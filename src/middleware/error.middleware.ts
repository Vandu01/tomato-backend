
import type { ErrorRequestHandler, RequestHandler } from "express";
import { AppError } from "../utils/errors.js";
import { env } from "../config/env.js";

export const notFoundHandler: RequestHandler = (req, res, next) => {
  next(new AppError(`Route ${req.originalUrl} not found`, 404));
};

export const errorHandler: ErrorRequestHandler = (
  error,
  req,
  res,
  next
) => {
  const statusCode =
    error instanceof AppError ? error.statusCode : 500;

  const message =
    error instanceof AppError
      ? error.message
      : "Internal server error";

  if (statusCode === 500) {
    console.error(error);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(env.NODE_ENV === "development" && {
      stack: error instanceof Error ? error.stack : undefined
    })
  });
};
