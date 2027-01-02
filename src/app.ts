import express, { Request, Response } from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import type { createAuth } from "./config/auth.js";
import {
  verifyToken,
  type AuthenticatedRequest
} from "./middlewares/auth.middleware.js";

import userRoutes from "./modules/user/user.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import cropRoutes from "./modules/crop/crop.routes.js";
import batchRoutes from "./modules/batch/batch.routes.js";
import orderRoutes from "./modules/order/order.routes.js";
import paymentRoutes from "./modules/payment/payment.routes.js";
import aiRoutes from "./modules/ai/ai.routes.js";

export const createApp = (
  auth: ReturnType<typeof createAuth>
) => {
  const app = express();

  app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
    exposedHeaders: ["set-auth-jwt"]
  }));

  app.all("/api/auth/*splat", toNodeHandler(auth));

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/", (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: "Welcome to KrishiHaat API"
    });
  });

  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: "KrishiHaat server is running",
      timestamp: new Date().toISOString()
    });
  });

  app.get(
    "/api/test/protected",
    verifyToken,
    (req, res) => {
      const user = (req as AuthenticatedRequest).authUser;

      res.status(200).json({
        success: true,
        message: "JWT authentication successful",
        user
      });
    }
  );

  app.use("/api/admin", userRoutes);
app.use("/api/admin", adminRoutes);
  app.use("/api/crops", cropRoutes);
  app.use("/api/batches", batchRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/ai", aiRoutes);

  return app;
};
