import type { Request, Response } from "express";
import mongoose from "mongoose";
import Payment from "./payment.model.js";
import Order from "../order/order.model.js";
import { AuthenticatedRequest } from "../../middlewares/auth.middleware.js";
import {
  initiateBuyerPayment,
  validateAndCompletePayment,
  verifyAndMarkPaymentFailed
} from "./payment.service.js";

const getBuyerId = (req: Request) =>
  (req as AuthenticatedRequest).authUser?.id;

const getClientUrl = () =>
  process.env.CLIENT_URL || "http://localhost:3000";


export const listMyPayments = async (req: Request, res: Response) => {
  try {
    const buyerId = getBuyerId(req);

    if (!buyerId) {
      res.status(401).json({
        success: false,
        message: "Authentication required."
      });
      return;
    }

    const orders = await Order.find({ buyerId }).select("_id").lean();
    const orderIds = orders.map((order) => order._id);

    const payments = orderIds.length
      ? await Payment.find({ orderId: { $in: orderIds } })
          .select("_id orderId transactionId amount currency status createdAt updatedAt")
          .sort({ createdAt: -1 })
          .lean()
      : [];

    res.status(200).json({
      success: true,
      total: payments.length,
      data: payments
    });
  } catch (error) {
    console.error("Payment history error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve payment history."
    });
  }
};
export const initiatePayment = async (req: Request, res: Response) => {
  try {
    const buyerId = getBuyerId(req);
    const orderIdParam = req.params.orderId;
    const orderId = Array.isArray(orderIdParam)
      ? orderIdParam[0]
      : orderIdParam;

    if (!buyerId) {
      res.status(401).json({
        success: false,
        message: "Authentication required."
      });
      return;
    }

    if (!orderId || !mongoose.isValidObjectId(orderId)) {
      res.status(400).json({
        success: false,
        message: "Invalid order ID."
      });
      return;
    }

    const database = mongoose.connection.db;

    if (!database) {
      throw new Error("Database unavailable.");
    }

    const buyer = await database.collection("user").findOne({
      $or: [
        { id: buyerId },
        { _id: new mongoose.Types.ObjectId(buyerId) }
      ]
    });

    if (!buyer || typeof buyer.email !== "string") {
      res.status(404).json({
        success: false,
        message: "Buyer account not found."
      });
      return;
    }

    const result = await initiateBuyerPayment(
      orderId,
      buyerId,
      {
        name: typeof buyer.name === "string"
          ? buyer.name
          : "KrishiHaat Buyer",
        email: buyer.email
      }
    );

    res.status(200).json({
      success: true,
      message: "Payment session created.",
      data: result
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Payment initiation failed.";

    if (message === "PAYMENT_ALREADY_INITIATED") {
      res.status(409).json({
        success: false,
        message: "A payment session is already active for this order."
      });
      return;
    }

    const clientErrors = [
      "INVALID_ORDER_ID",
      "ORDER_NOT_AVAILABLE",
      "MINIMUM_PAYMENT_AMOUNT_NOT_MET"
    ];

    res.status(clientErrors.includes(message) ? 400 : 502).json({
      success: false,
      message
    });
  }
};

const processSuccessCallback = async (req: Request, res: Response) => {
  const transactionId = String(req.body?.tran_id || "");
  const validationId = String(req.body?.val_id || "");

  try {
    if (!transactionId || !validationId) {
      throw new Error("PAYMENT_CALLBACK_DATA_MISSING");
    }

    const result = await validateAndCompletePayment(
      transactionId,
      validationId
    );

    const payment = await Payment.findOne({
      transactionId
    }).lean();

    const orderId = payment?.orderId?.toString() || "";

    if (
      result.status === "validated" ||
      result.status === "already_processed"
    ) {
      res.redirect(
        `${getClientUrl()}/payment/success?orderId=${encodeURIComponent(orderId)}`
      );
      return;
    }

    res.redirect(
      `${getClientUrl()}/payment/fail?reason=${encodeURIComponent(result.status)}`
    );
  } catch {
    res.redirect(`${getClientUrl()}/payment/fail?reason=validation_failed`);
  }
};

export const paymentSuccess = async (req: Request, res: Response) => {
  await processSuccessCallback(req, res);
};

const processFailureCallback = async (
  req: Request,
  res: Response,
  destination: "fail" | "cancel"
) => {
  const transactionId = String(
    req.body?.tran_id || req.query?.tran_id || ""
  );

  try {
    if (transactionId) {
      await verifyAndMarkPaymentFailed(transactionId);
    }
  } catch (error) {
    console.error("Payment failure verification error:", error);
  }

  res.redirect(`${getClientUrl()}/payment/${destination}`);
};

export const paymentFail = async (req: Request, res: Response) => {
  await processFailureCallback(req, res, "fail");
};

export const paymentCancel = async (req: Request, res: Response) => {
  await processFailureCallback(req, res, "cancel");
};

export const paymentIpn = async (req: Request, res: Response) => {
  const transactionId = String(req.body?.tran_id || "");
  const validationId = String(req.body?.val_id || "");
  const gatewayStatus = String(req.body?.status || "");

  try {
    if (gatewayStatus === "VALID" && transactionId && validationId) {
      const result = await validateAndCompletePayment(
        transactionId,
        validationId
      );

      res.status(200).json({
        success: true,
        result
      });
      return;
    }

    if (
      gatewayStatus === "FAILED" ||
      gatewayStatus === "CANCELLED"
    ) {
      // A failure notification alone is not sufficient proof.
      // Keep the payment unchanged until a trusted verification mechanism exists.
      res.status(200).json({
        success: true,
        message: "Failure notification received; payment state was not changed.",
        transactionId: transactionId || undefined
      });
      return;
    }

    res.status(400).json({
      success: false,
      message: "Unsupported payment notification."
    });
  } catch {
    res.status(400).json({
      success: false,
      message: "Payment notification could not be processed."
    });
  }
};
