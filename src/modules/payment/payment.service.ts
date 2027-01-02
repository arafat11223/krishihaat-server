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


const queryTransactionById = async (transactionId: string) => {
  const { storeId, storePassword } = getCredentials();

  const queryUrl = new URL(
    `${getGatewayBaseUrl()}/validator/api/merchantTransIDvalidationAPI.php`
  );

  queryUrl.searchParams.set("tran_id", transactionId);
  queryUrl.searchParams.set("store_id", storeId);
  queryUrl.searchParams.set("store_passwd", storePassword);
  queryUrl.searchParams.set("v", "1");
  queryUrl.searchParams.set("format", "json");

  const response = await fetch(queryUrl, {
    method: "GET",
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error("PAYMENT_STATUS_QUERY_UNAVAILABLE");
  }

  const result = await response.json() as {
    APIConnect?: string;
    element?: Array<Record<string, unknown>>;
  };

  if (result.APIConnect !== "DONE") {
    throw new Error("PAYMENT_STATUS_QUERY_UNAVAILABLE");
  }

  const matches = (result.element || []).filter(
    (item) => item.tran_id === transactionId
  );

  if (matches.length === 0) {
    throw new Error("PAYMENT_STATUS_UNCONFIRMED");
  }

  return matches;
};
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
    paymentStatus: { $in: ["pending", "failed"] }
  });

  if (!order) throw new Error("ORDER_NOT_AVAILABLE");

  if (order.totalAmount < 10) {
    throw new Error("MINIMUM_PAYMENT_AMOUNT_NOT_MET");
  }

  const { storeId, storePassword } = getCredentials();

  const activePayment = await Payment.findOne({
    orderId: order._id,
    status: { $in: ["pending", "processing"] }
  });

  if (activePayment) {
    if (activePayment.status === "processing") {
      throw new Error("PAYMENT_ALREADY_INITIATED");
    }

    const gatewayResults = await queryTransactionById(
      activePayment.transactionId
    );

    const validResult = gatewayResults.find(
      (item) => item.status === "VALID" || item.status === "VALIDATED"
    );

    if (validResult) {
      if (typeof validResult.val_id !== "string" || !validResult.val_id) {
        throw new Error("PAYMENT_STATUS_UNCONFIRMED");
      }

      await validateAndCompletePayment(
        activePayment.transactionId,
        validResult.val_id
      );

      throw new Error("ORDER_NOT_AVAILABLE");
    }

    const allFailed = gatewayResults.every(
      (item) => item.status === "FAILED"
    );

    if (!allFailed) {
      throw new Error("PAYMENT_ALREADY_INITIATED");
    }

    const allAmountsMatch = gatewayResults.every(
      (item) =>
        Number.isFinite(Number(item.amount)) &&
        Number(item.amount).toFixed(2) ===
          activePayment.amount.toFixed(2)
    );

    const allCurrenciesMatch = gatewayResults.every(
      (item) =>
        item.currency_type === "BDT" &&
        (item.currency === undefined || item.currency === "BDT")
    );

    if (!allAmountsMatch || !allCurrenciesMatch) {
      throw new Error("PAYMENT_STATUS_UNCONFIRMED");
    }

    const failedPayment = await Payment.updateOne(
      {
        _id: activePayment._id,
        status: "pending"
      },
      {
        $set: {
          status: "failed",
          gatewayData: {
            transactionQuery: gatewayResults
          }
        }
      }
    );

    if (failedPayment.modifiedCount !== 1) {
      throw new Error("PAYMENT_ALREADY_INITIATED");
    }
  }

  // Allow retry only after the previous payment is no longer active.
  if (order.paymentStatus === "failed") {
    const resetOrder = await Order.updateOne(
      {
        _id: order._id,
        buyerId,
        status: "pending",
        paymentStatus: "failed"
      },
      {
        $set: { paymentStatus: "pending" }
      }
    );

    if (resetOrder.modifiedCount !== 1) {
      throw new Error("ORDER_NOT_AVAILABLE");
    }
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

  if (payment.status === "refund_pending" || payment.status === "refunded") {
    return { status: payment.status };
  }

  if (payment.status !== "pending" && payment.status !== "failed") {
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

  if (!response.ok) {
    throw new Error("PAYMENT_VALIDATION_UNAVAILABLE");
  }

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

  if (
    !validStatus ||
    result.tran_id !== transactionId ||
    result.val_id !== validationId ||
    !validAmount ||
    !validCurrencyAmount ||
    !validCurrency
  ) {
    throw new Error("PAYMENT_VALIDATION_FAILED");
  }

  // A delayed success for a payment already marked failed
  // must be refunded, never used to deduct inventory.
  if (payment.status === "failed") {
    const refundedPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: "failed" },
      {
        $set: {
          status: "refund_pending",
          gatewayData: result
        }
      },
      { new: true }
    );

    if (refundedPayment) {
      return { status: "refund_pending" };
    }

    const latest = await Payment.findById(payment._id);
    return { status: latest?.status || "already_processed" };
  }

  const session = await mongoose.startSession();

  try {
    let outcome = "processing";

    await session.withTransaction(async () => {
      const currentPayment = await Payment.findById(payment._id).session(session);

      if (!currentPayment) {
        throw new Error("PAYMENT_NOT_FOUND");
      }

      if (currentPayment.status === "validated") {
        outcome = "already_processed";
        return;
      }

      if (
        currentPayment.status === "refund_pending" ||
        currentPayment.status === "refunded"
      ) {
        outcome = currentPayment.status;
        return;
      }

      if (currentPayment.status === "failed") {
        await Payment.updateOne(
          { _id: payment._id, status: "failed" },
          {
            $set: {
              status: "refund_pending",
              gatewayData: result
            }
          },
          { session }
        );

        outcome = "refund_pending";
        return;
      }

      if (currentPayment.status !== "pending") {
        outcome = currentPayment.status;
        return;
      }

      const order = await Order.findById(payment.orderId).session(session);

      if (!order) {
        await Payment.updateOne(
          { _id: payment._id, status: currentPayment.status },
          {
            $set: {
              status: "refund_pending",
              gatewayData: result
            }
          },
          { session }
        );

        outcome = "refund_pending";
        return;
      }

      // Never deduct stock twice for an already-paid order.
      if (
        order.paymentStatus === "paid" ||
        order.status === "confirmed" ||
        order.status === "dispatched" ||
        order.status === "delivered"
      ) {
        await Payment.updateOne(
          { _id: payment._id, status: currentPayment.status },
          {
            $set: {
              status: "refund_pending",
              gatewayData: result
            }
          },
          { session }
        );

        outcome = "refund_pending";
        return;
      }

      // A different active payment takes priority.
      const otherActivePayment = await Payment.findOne({
        orderId: payment.orderId,
        _id: { $ne: payment._id },
        status: { $in: ["pending", "processing"] }
      }).session(session);

      if (otherActivePayment) {
        await Payment.updateOne(
          { _id: payment._id, status: currentPayment.status },
          {
            $set: {
              status: "refund_pending",
              gatewayData: result
            }
          },
          { session }
        );

        outcome = "refund_pending";
        return;
      }

      if (
        order.status !== "pending" ||
        order.paymentStatus !== "pending"
      ) {
        await Payment.updateOne(
          { _id: payment._id, status: currentPayment.status },
          {
            $set: {
              status: "refund_pending",
              gatewayData: result
            }
          },
          { session }
        );

        if (order.paymentStatus === "pending") {
          await Order.updateOne(
            { _id: order._id, paymentStatus: "pending" },
            { $set: { paymentStatus: "refund_pending" } },
            { session }
          );
        }

        outcome = "refund_pending";
        return;
      }

      // Claim this transaction before changing inventory.
      const claimedPayment = await Payment.findOneAndUpdate(
        {
          _id: payment._id,
          status: currentPayment.status
        },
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

        if (latest?.status === "failed") {
          await Payment.updateOne(
            { _id: payment._id, status: "failed" },
            {
              $set: {
                status: "refund_pending",
                gatewayData: result
              }
            },
            { session }
          );

          outcome = "refund_pending";
        } else {
          outcome = latest?.status || "already_processed";
        }

        return;
      }

      // Atomic conditional stock deduction.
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
          { _id: order._id, paymentStatus: "pending" },
          {
            $set: {
              status: "cancelled",
              paymentStatus: "refund_pending"
            }
          },
          { session }
        );

        await Payment.updateOne(
          { _id: payment._id, status: "processing" },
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

      const confirmedOrder = await Order.updateOne(
        { _id: order._id, paymentStatus: "pending" },
        {
          $set: {
            status: "confirmed",
            paymentStatus: "paid"
          }
        },
        { session }
      );

      if (confirmedOrder.matchedCount !== 1) {
        throw new Error("ORDER_CONFIRMATION_CONFLICT");
      }

      const validatedPayment = await Payment.updateOne(
        { _id: payment._id, status: "processing" },
        { $set: { status: "validated" } },
        { session }
      );

      if (validatedPayment.matchedCount !== 1) {
        throw new Error("PAYMENT_VALIDATION_CONFLICT");
      }

      outcome = "validated";
    });

    return { status: outcome };
  } finally {
    await session.endSession();
  }
};
export const verifyAndMarkPaymentFailed = async (transactionId: string) => {
  if (!transactionId) return false;

  const payment = await Payment.findOne({ transactionId });

  if (!payment) return false;

  if (payment.status === "failed") return true;

  if (payment.status !== "pending") return false;

  // Never trust the browser callback alone.
  // Verify the transaction directly with SSLCommerz.
  const gatewayResults = await queryTransactionById(transactionId);

  const verifiedFailure = gatewayResults.find((item) => {
    const failedStatus =
      item.status === "FAILED" || item.status === "CANCELLED";

    const validAmount =
      Number.isFinite(Number(item.amount)) &&
      Number(item.amount).toFixed(2) === payment.amount.toFixed(2);

    const validCurrency =
      item.currency_type === "BDT" &&
      (item.currency === undefined || item.currency === "BDT");

    return (
      item.tran_id === transactionId &&
      failedStatus &&
      validAmount &&
      validCurrency
    );
  });

  if (!verifiedFailure) return false;

  const failedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: "pending" },
    { $set: { status: "failed" } },
    { new: true }
  );

  if (!failedPayment) {
    const latest = await Payment.findById(payment._id);
    return latest?.status === "failed";
  }

  await Order.updateOne(
    {
      _id: payment.orderId,
      paymentStatus: "pending"
    },
    { $set: { paymentStatus: "failed" } }
  );

  return true;
};

