
import express from "express";
import cors from "cors";
import helmet from "helmet";
import authRoutes from "./module/auth/auth.routes.js";
import { notFoundHandler, errorHandler } from "./middleware/error.middleware.js";
import { authenticate } from "./middleware/auth.middleware.js";
import { authorizeRoles } from "./middleware/role.middleware.js";
import orderRoutes from "./module/orders/order.routes.js";
import restaurantRoutes from "./module/restaurant/restaurant.routes.js";
import paymentRoutes from "./module/payments/payment.routes.js";
import supportRoutes from "./module/support/support.routes.js";
import { registerSwagger } from "./config/swagger.js";

import riderRoutes from "./module/riders/rider.routes.js";

const app = express();

app.use(helmet());
app.use(cors());


// Payment webhook must receive the raw body.
app.use("/api/payments", paymentRoutes);


app.use(
  express.json({
    limit: "1mb"
  })
);

// Authentication routes
app.use("/api/auth", authRoutes);



app.use("/api/orders", orderRoutes);

app.use("/api/restaurants", restaurantRoutes);

app.use("/api/riders", riderRoutes);

//support

app.use("/api/support", supportRoutes);


registerSwagger(app);

// Health check endpoint
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Tomato backend is running",
    timestamp: new Date().toISOString()
  });
});

// Protected test endpoint
app.get(
  "/api/auth/profile",
  authenticate,
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "You are authenticated",
      user: (req as any).user
    });
  }
);

// Customer-only test endpoint
app.get(
  "/api/auth/customer-only",
  authenticate,
  authorizeRoles("CUSTOMER"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Customer access granted"
    });
  }
);

// 404 handler
app.use(notFoundHandler);

// Global error handler
app.use(errorHandler);

export default app;
