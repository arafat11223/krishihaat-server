import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import Payment from "./payment.model.js";
import Order from "../order/order.model.js";
import Batch from "../batch/batch.model.js";

const getGatewayBaseUrl = () =>
  process.env.SSLCOMMERZ_IS_LIVE === "true"
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";

const getCredentials = () => {
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;

  if (!storeId || !storePassword) {
    throw new Error("SSLCOMMERZ credentials are not configured.");
  }

  return { storeId, storePassword };
};

interface CustomerInfo {
  name: string;
  email: string;
}

export const initiateBuyerPayment = async (
  orderId: string,
  buyerId: string,
  customer: CustomerInfo
) => {
  if (!mongoose.isValidObjectId(orderId)) {
    throw new Error("INVALID_ORDER_ID");
  }

  const order = await Order.findOne({
    _id: orderId,
    buyerId,
    status: "pending",
    paymentStatus: "pending"
  });

  if (!order) throw new Error("ORDER_NOT_AVAILABLE");

  if (order.totalAmount < 10) {
    throw new Error("MINIMUM_PAYMENT_AMOUNT_NOT_MET");
  }

  const { storeId, storePassword } = getCredentials();

  const activePayment = await Payment.findOne({
    orderId: order._id,
    status: { $in: ["pending", "processing"] }
  }).lean();

  if (activePayment) {
    throw new Error("PAYMENT_ALREADY_INITIATED");
  }

  const transactionId = `KH_${randomUUID().replace(/-/g, "")}`;

  let payment;

  try {
    payment = await Payment.create({
      orderId: order._id,
      transactionId,
      amount: order.totalAmount,
      currency: "BDT",
      status: "pending"
    });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new Error("PAYMENT_ALREADY_INITIATED");
    }

    throw error;
  }

  const serverUrl = process.env.BETTER_AUTH_URL || "http://localhost:5000";
  const form = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePassword,
    total_amount: order.totalAmount.toFixed(2),
    currency: "BDT",
    tran_id: transactionId,
    success_url: `${serverUrl}/api/payments/success`,
    fail_url: `${serverUrl}/api/payments/fail`,
    cancel_url: `${serverUrl}/api/payments/cancel`,
    ipn_url: `${serverUrl}/api/payments/ipn`,
    shipping_method: "NO",
    product_name: "KrishiHaat Harvest Order",
    product_category: "Agriculture",
    product_profile: "general",
    cus_name: customer.name || "KrishiHaat Buyer",
    cus_email: customer.email,
    cus_add1: "Bangladesh",
    cus_city: "Chattogram",
    cus_postcode: "4000",
    cus_country: "Bangladesh",
    cus_phone: "01700000000"
  });

  try {
    const response = await fetch(
      `${getGatewayBaseUrl()}/gwprocess/v4/api.php`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: form,
        signal: AbortSignal.timeout(30000)
      }
    );

    if (!response.ok) throw new Error("GATEWAY_REQUEST_FAILED");

    const result = await response.json() as {
      status?: string;
      GatewayPageURL?: string;
      failedreason?: string;
    };

    if (
      result.status !== "SUCCESS" ||
      !result.GatewayPageURL ||
      !result.GatewayPageURL.startsWith("https://")
    ) {
      throw new Error(result.failedreason || "GATEWAY_SESSION_FAILED");
    }

    payment.gatewayData = {
      sessionCreated: true
    };
    await payment.save();

    return {
      paymentId: payment._id,
      transactionId,
      gatewayUrl: result.GatewayPageURL
    };
  } catch (error) {
    try {
      await Payment.updateOne(
        { _id: payment._id, status: "pending" },
        {
          $set: {
            status: "failed",
            gatewayData: {
              sessionCreated: false,
              failureReason: error instanceof Error
                ? error.message
                : "Unknown gateway error"
            }
          }
        }
      );
    } catch (updateError) {
      console.error(
        "Failed to update payment after gateway error:",
        updateError
      );
    }

    throw error;
  }
};

export const validateAndCompletePayment = async (
  transactionId: string,
  validationId: string
) => {
  const payment = await Payment.findOne({ transactionId });

  if (!payment) throw new Error("PAYMENT_NOT_FOUND");

  if (payment.status === "validated") {
    return { status: "already_processed" };
  }

  if (payment.status !== "pending") {
    return { status: payment.status };
  }

  const { storeId, storePassword } = getCredentials();
  const validationUrl = new URL(
    `${getGatewayBaseUrl()}/validator/api/validationserverAPI.php`
  );

  validationUrl.searchParams.set("val_id", validationId);
  validationUrl.searchParams.set("store_id", storeId);
  validationUrl.searchParams.set("store_passwd", storePassword);
  validationUrl.searchParams.set("v", "1");
  validationUrl.searchParams.set("format", "json");

  const response = await fetch(validationUrl, {
    method: "GET",
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) throw new Error("PAYMENT_VALIDATION_UNAVAILABLE");

  const result = await response.json() as Record<string, unknown>;

  const validStatus =
    result.status === "VALID" || result.status === "VALIDATED";

  const validAmount =
    Number.isFinite(Number(result.amount)) &&
    Number(result.amount).toFixed(2) === payment.amount.toFixed(2);

  const validCurrencyAmount =
    Number.isFinite(Number(result.currency_amount)) &&
    Number(result.currency_amount).toFixed(2) === payment.amount.toFixed(2);

  const validCurrency =
    result.currency === "BDT" &&
    result.currency_type === "BDT";

  const validValidationId = result.val_id === validationId;

  if (
    !validStatus ||
    result.tran_id !== transactionId ||
    !validValidationId ||
    !validAmount ||
    !validCurrencyAmount ||
    !validCurrency
  ) {
    throw new Error("PAYMENT_VALIDATION_FAILED");
  }

  const session = await mongoose.startSession();

  try {
    let outcome = "processing";

    await session.withTransaction(async () => {
      const claimedPayment = await Payment.findOneAndUpdate(
        { _id: payment._id, status: "pending" },
        {
          $set: {
            status: "processing",
            gatewayData: result
          }
        },
        { new: true, session }
      );

      if (!claimedPayment) {
        const latest = await Payment.findById(payment._id).session(session);
        outcome = latest?.status || "already_processed";
        return;
      }

      const order = await Order.findById(payment.orderId).session(session);

      if (
        !order ||
        order.status !== "pending" ||
        order.paymentStatus !== "pending"
      ) {
        await Payment.updateOne(
          { _id: payment._id },
          { $set: { status: "refund_pending" } },
          { session }
        );

        if (order) {
          await Order.updateOne(
            { _id: order._id },
            {
              $set: {
                status: "cancelled",
                paymentStatus: "refund_pending"
              }
            },
            { session }
          );
        }

        outcome = "refund_pending";
        return;
      }

      // Atomic conditional stock deduction: prevents overselling.
      const updatedBatch = await Batch.findOneAndUpdate(
        {
          _id: order.batchId,
          status: "open",
          availableKg: { $gte: order.quantityKg }
        },
        {
          $inc: { availableKg: -order.quantityKg }
        },
        {
          new: true,
          session
        }
      );

      if (!updatedBatch) {
        await Order.updateOne(
          { _id: order._id },
          {
            $set: {
              status: "cancelled",
              paymentStatus: "refund_pending"
            }
          },
          { session }
        );

        await Payment.updateOne(
          { _id: payment._id },
          { $set: { status: "refund_pending" } },
          { session }
        );

        outcome = "refund_pending";
        return;
      }

      if (updatedBatch.availableKg === 0) {
        await Batch.updateOne(
          { _id: updatedBatch._id, availableKg: 0 },
          { $set: { status: "sold_out" } },
          { session }
        );
      }

      await Order.updateOne(
        { _id: order._id },
        {
          $set: {
            status: "confirmed",
            paymentStatus: "paid"
          }
        },
        { session }
      );

      await Payment.updateOne(
        { _id: payment._id },
        { $set: { status: "validated" } },
        { session }
      );

      outcome = "validated";
    });

    return { status: outcome };
  } finally {
    await session.endSession();
  }
};

export const markPaymentFailed = async (transactionId: string) => {
  const payment = await Payment.findOneAndUpdate(
    { transactionId, status: "pending" },
    { $set: { status: "failed" } },
    { new: true }
  );

  if (payment) {
    await Order.updateOne(
      {
        _id: payment.orderId,
        paymentStatus: "pending"
      },
      { $set: { paymentStatus: "failed" } }
    );
  }

  return payment;
};
