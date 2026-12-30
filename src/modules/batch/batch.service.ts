import mongoose from "mongoose";
import Batch from "./batch.model.js";
import Crop from "../crop/crop.model.js";

export const getOpenBatches = async () => {
  return Batch.find({ status: "open" })
    .populate("cropId", "name category image")
    .sort({ harvestDate: 1 });
};

export const getOperatorBatches = async (operatorId: string) => {
  return Batch.find({ operatorId })
    .populate("cropId", "name category image")
    .sort({ createdAt: -1 });
};

export const createBatch = async (
  data: {
    title: string;
    cropId: string;
    operatorId: string;
    district: string;
    harvestDate: Date;
    totalKg: number;
    pricePerKg: number;
    minimumOrderKg: number;
    deliveryCharge: number;
    description?: string;
    image?: string;
  }
) => {
  const crop = await Crop.findOne({
    _id: data.cropId,
    isActive: true
  });

  if (!crop) {
    throw new Error("ACTIVE_CROP_NOT_FOUND");
  }

  return Batch.create({
    ...data,
    availableKg: data.totalKg,
    status: "open"
  });
};

export const changeBatchStatus = async (
  batchId: string,
  operatorId: string,
  status: "dispatched" | "delivered"
) => {
  const currentBatch = await Batch.findOne({
    _id: new mongoose.Types.ObjectId(batchId),
    operatorId
  });

  if (!currentBatch) {
    return { error: "NOT_FOUND" as const };
  }

  const allowedTransition =
    (currentBatch.status === "open" && status === "dispatched") ||
    (currentBatch.status === "dispatched" && status === "delivered");

  if (!allowedTransition) {
    return { error: "INVALID_TRANSITION" as const };
  }

  currentBatch.status = status;
  await currentBatch.save();

  return { data: currentBatch };
};
