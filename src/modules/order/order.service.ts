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

export const getBuyerOrders = async (buyerId: string, status?: string) => {
  const filter: Record<string, unknown> = { buyerId };
  if (status) filter.status = status;
  return Order.find(filter)
    .populate({
      path: "batchId",
      select: "title district harvestDate status"
    })
    .sort({ createdAt: -1 });
};


export const getOperatorBatchOrders = async (operatorId: string) => {
  const batches = await Batch.find({ operatorId }).select("_id");

  if (batches.length === 0) return [];

  const batchIds = batches.map((batch) => batch._id);

  const orders = await Order.find({ batchId: { $in: batchIds } })
    .populate({
      path: "batchId",
      select: "title district harvestDate status pricePerKg"
    })
    .sort({ createdAt: -1 });

  const buyerIds = [...new Set(orders.map((order) => order.buyerId))];
  const validBuyerIds = buyerIds
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const buyers = validBuyerIds.length
    ? await mongoose.connection.collection("user")
        .find(
          { _id: { $in: validBuyerIds } },
          { projection: { name: 1 } }
        )
        .toArray()
    : [];

  const buyerNames = new Map(
    buyers.map((buyer) => [String(buyer._id), buyer.name || "Buyer"])
  );

  return orders.map((order) => {
    const item = order.toObject();
    return {
      ...item,
      buyer: {
        name: buyerNames.get(order.buyerId) || "Buyer"
      }
    };
  });
};
