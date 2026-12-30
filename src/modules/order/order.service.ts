import mongoose from "mongoose";
import Order from "./order.model.js";
import Batch from "../batch/batch.model.js";

export const createBuyerOrder = async (
  buyerId: string,
  batchId: string,
  quantityKg: number
) => {
  if (!mongoose.isValidObjectId(batchId)) {
    throw new Error("INVALID_BATCH_ID");
  }

  const batch = await Batch.findOne({
    _id: batchId,
    status: "open"
  });

  if (!batch) {
    throw new Error("BATCH_NOT_AVAILABLE");
  }

  if (quantityKg < batch.minimumOrderKg) {
    throw new Error("BELOW_MINIMUM_ORDER");
  }

  if (quantityKg > batch.availableKg) {
    throw new Error("INSUFFICIENT_STOCK");
  }

  const unitPrice = batch.pricePerKg;
  const subtotal = quantityKg * unitPrice;
  const deliveryCharge = batch.deliveryCharge;
  const totalAmount = subtotal + deliveryCharge;

  if (!Number.isFinite(totalAmount)) {
    throw new Error("INVALID_ORDER_AMOUNT");
  }

  return Order.create({
    batchId: batch._id,
    buyerId,
    quantityKg,
    unitPrice,
    subtotal,
    deliveryCharge,
    totalAmount,
    status: "pending",
    paymentStatus: "pending"
  });
};

export const getBuyerOrders = async (buyerId: string) => {
  return Order.find({ buyerId })
    .populate({
      path: "batchId",
      select: "title district harvestDate status"
    })
    .sort({ createdAt: -1 });
};
