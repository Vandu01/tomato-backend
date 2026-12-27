
import { Router } from "express";
import express from "express";
import { paymentWebhookController } from "./payment.controller.js";

const router = Router();

router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  paymentWebhookController
);

export default router;
