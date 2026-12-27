
import swaggerUi from "swagger-ui-express";
import type { Express } from "express";

const swaggerDocument = {
  openapi: "3.0.0",
  info: {
    title: "Tomato Food Delivery API",
    version: "1.0.0",
    description:
      "Backend API for food ordering, rider dispatch, payments, tracking and customer support."
  },
  servers: [
    {
      url: "http://localhost:5000",
      description: "Local development server"
    }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT"
      }
    }
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/health": {
      get: {
        summary: "Check backend health",
        security: [],
        responses: {
          "200": { description: "Backend is running" }
        }
      }
    },
    "/api/auth": {
      post: {
        summary: "Authentication API",
        description: "See authentication routes for available operations.",
        security: [],
        responses: {
          "200": { description: "Authentication response" }
        }
      }
    },
    "/api/orders": {
      post: {
        summary: "Create an order",
        parameters: [
          {
            name: "Idempotency-Key",
            in: "header",
            required: true,
            schema: { type: "string" }
          }
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  restaurantId: { type: "string" },
                  items: { type: "array", items: { type: "object" } }
                }
              }
            }
          }
        },
        responses: {
          "201": { description: "Order created" },
          "400": { description: "Invalid request" }
        }
      }
    },
    "/api/orders/{orderId}": {
      get: {
        summary: "Get order details",
        parameters: [
          {
            name: "orderId",
            in: "path",
            required: true,
            schema: { type: "string" }
          }
        ],
        responses: {
          "200": { description: "Order details" },
          "404": { description: "Order not found" }
        }
      }
    },
    "/api/orders/{orderId}/track": {
      get: {
        summary: "Track order using Server-Sent Events",
        parameters: [
          {
            name: "orderId",
            in: "path",
            required: true,
            schema: { type: "string" }
          }
        ],
        responses: {
          "200": {
            description: "SSE tracking stream",
            content: {
              "text/event-stream": {
                schema: { type: "string" }
              }
            }
          }
        }
      }
    },
    "/api/orders/{orderId}/status": {
      post: {
        summary: "Update order status",
        parameters: [
          {
            name: "orderId",
            in: "path",
            required: true,
            schema: { type: "string" }
          }
        ],
        responses: {
          "200": { description: "Order status updated" }
        }
      }
    },
    "/api/riders/{id}/location": {
      post: {
        summary: "Update rider location",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" }
          }
        ],
        responses: {
          "200": { description: "Rider location updated" }
        }
      }
    },
    "/api/riders/{id}/offers": {
      get: {
        summary: "Get rider dispatch offers",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" }
          }
        ],
        responses: {
          "200": { description: "Rider offers" }
        }
      }
    },
    "/api/riders/{id}/offers/{offerId}/accept": {
      post: {
        summary: "Accept a dispatch offer",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" }
          },
          {
            name: "offerId",
            in: "path",
            required: true,
            schema: { type: "string" }
          }
        ],
        responses: {
          "200": { description: "Offer accepted" }
        }
      }
    },
    "/api/payments/webhook": {
      post: {
        summary: "Receive payment provider webhook",
        description: "Requires X-Signature HMAC header.",
        security: [],
        responses: {
          "200": { description: "Webhook processed" },
          "400": { description: "Invalid webhook" }
        }
      }
    },
    "/api/support/ask": {
      post: {
        summary: "Ask order support",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["orderId", "question"],
                properties: {
                  orderId: { type: "string", format: "uuid" },
                  question: { type: "string" }
                }
              }
            }
          }
        },
        responses: {
          "200": { description: "Support answer and delay analysis" }
        }
      }
    }
  }
};

export const registerSwagger = (app: Express) => {
  app.get("/docs.json", (_req, res) => {
    res.json(swaggerDocument);
  });

  app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));
};

