import type { Request, Response } from "express";
import {
  createBuyerOrder,
  getBuyerOrders,
  getOperatorBatchOrders
} from "./order.service.js";
import type { AuthenticatedRequest } from "../../middlewares/auth.middleware.js";

export const addOrder = async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).authUser;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required."
      });
      return;
    }

    const { batchId, quantityKg } = req.body;

    if (
      typeof batchId !== "string" ||
      typeof quantityKg !== "number" ||
      !Number.isFinite(quantityKg) ||
      quantityKg <= 0
    ) {
      res.status(400).json({
        success: false,
        message: "Valid batch ID and quantity are required."
      });
      return;
    }

    const order = await createBuyerOrder(
      user.id,
      batchId,
      quantityKg
    );

    res.status(201).json({
      success: true,
      message: "Order created successfully. Please complete payment.",
      data: order
    });
  } catch (error) {
    if (error instanceof Error) {
      const messages: Record<string, { status: number; message: string }> = {
        INVALID_BATCH_ID: {
          status: 400,
          message: "Invalid batch ID."
        },
        BATCH_NOT_AVAILABLE: {
          status: 404,
          message: "Batch is not available for ordering."
        },
        BELOW_MINIMUM_ORDER: {
          status: 400,
          message: "Quantity is below the minimum order."
        },
        INSUFFICIENT_STOCK: {
          status: 400,
          message: "Requested quantity exceeds available stock."
        },
        INVALID_ORDER_AMOUNT: {
          status: 400,
          message: "Invalid order amount."
        }
      };

      const knownError = messages[error.message];

      if (knownError) {
        res.status(knownError.status).json({
          success: false,
          message: knownError.message
        });
        return;
      }
    }

    console.error("Order creation error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create order."
    });
  }
};

export const listMyOrders = async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).authUser;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required."
      });
      return;
    }

    const requestedStatus = req.query.status;
    const allowedStatuses = [
      "pending", "confirmed", "dispatched",
      "delivered", "cancelled"
    ];

    if (
      requestedStatus !== undefined &&
      (typeof requestedStatus !== "string" ||
       !allowedStatuses.includes(requestedStatus))
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid order status filter."
      });
      return;
    }

    const orders = await getBuyerOrders(
      user.id,
      typeof requestedStatus === "string" ? requestedStatus : undefined
    );

    res.status(200).json({
      success: true,
      total: orders.length,
      data: orders
    });
  } catch (error) {
    console.error("Order listing error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve your orders."
    });
  }
};


export const listOperatorBatchOrders = async (
  req: Request,
  res: Response
) => {
  try {
    const user = (req as AuthenticatedRequest).authUser;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required."
      });
      return;
    }

    const orders = await getOperatorBatchOrders(user.id);

    res.status(200).json({
      success: true,
      total: orders.length,
      data: orders
    });
  } catch (error) {
    console.error("Operator batch orders error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve batch orders."
    });
  }
};
