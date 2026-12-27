
import type { Request, Response } from "express";
import { createHmac, timingSafeEqual } from "crypto";
import { Prisma } from "@prisma/client";

import prisma from "../../config/database.js";
import { env } from "../../config/env.js";

export const paymentWebhookController = async (
  req: Request,
  res: Response
) => {
  try {
    const rawBody = req.body;

    if (!Buffer.isBuffer(rawBody)) {
      return res.status(400).json({
        success: false,
        message: "Raw request body is required",
      });
    }

    const signature = req.header("X-Signature");

    if (!signature) {
      return res.status(401).json({
        success: false,
        message: "Webhook signature is required",
      });
    }

    const signatureMatch = signature.match(/^t=(\d+),v1=([a-f0-9]+)$/i);

    if (!signatureMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid webhook signature format",
      });
    }

    const timestamp = Number(signatureMatch[1]);
    const receivedSignature = signatureMatch[2];

    // Reject signatures older than five minutes.
    if (Math.abs(Date.now() / 1000 - timestamp) > 300) {
      return res.status(401).json({
        success: false,
        message: "Webhook signature has expired",
      });
    }

    const expectedSignature = createHmac(
      "sha256",
      env.PAYMENT_WEBHOOK_SECRET
    )
      .update(`${timestamp}.${rawBody.toString("utf8")}`)
      .digest("hex");

    const receivedBuffer = Buffer.from(receivedSignature, "hex");
    const expectedBuffer = Buffer.from(expectedSignature, "hex");

    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(receivedBuffer, expectedBuffer)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid webhook signature",
      });
    }

    let payload: any;

    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid JSON payload",
      });
    }

    const { id, type, data } = payload;

    if (
      typeof id !== "string" ||
      !id.trim() ||
      type !== "payment.succeeded" ||
      !data ||
      typeof data.order_id !== "string" ||
      data.order_id.trim() === "" ||
      (typeof data.amount !== "number" &&
        typeof data.amount !== "string") ||
      !Number.isFinite(Number(data.amount)) ||
      Number(data.amount) <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment webhook payload",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingEvent = await tx.paymentWebhookEvent.findUnique({
        where: {
          providerEventId: id,
        },
      });

      if (existingEvent) {
        return { duplicate: true };
      }

      const order = await tx.order.findUnique({
        where: {
          id: data.order_id,
        },
      });

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      const paymentAmount = new Prisma.Decimal(data.amount);

      if (!paymentAmount.equals(order.total)) {
        throw new Error("PAYMENT_AMOUNT_MISMATCH");
      }

      await tx.payment.upsert({
        where: {
          orderId: order.id,
        },
        create: {
          orderId: order.id,
          amount: paymentAmount,
          status: "SUCCEEDED",
          providerRef: id,
        },
        update: {
          amount: paymentAmount,
          status: "SUCCEEDED",
          providerRef: id,
        },
      });

      await tx.paymentWebhookEvent.create({
        data: {
          providerEventId: id,
          eventType: type,
        },
      });

      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          type: "PAYMENT_SUCCEEDED",
          metadata: {
            paymentEventId: id,
            amount: paymentAmount.toString(),
          },
        },
      });

      return { duplicate: false };
    });

    return res.status(200).json({
      success: true,
      message: result.duplicate
        ? "Webhook already processed"
        : "Payment processed successfully",
      duplicate: result.duplicate,
    });
  } catch (error: any) {
    if (error.code === "P2002") {
      return res.status(200).json({
        success: true,
        message: "Webhook already processed",
        duplicate: true,
      });
    }

    if (error.message === "ORDER_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    if (error.message === "PAYMENT_AMOUNT_MISMATCH") {
      return res.status(400).json({
        success: false,
        message: "Payment amount does not match order total",
      });
    }

    console.error("Payment webhook error:", error);

    return res.status(500).json({
      success: false,
      message: "Payment webhook processing failed",
    });
  }
};
