import mongoose from "mongoose";
import Batch from "./batch.model.js";
import Crop from "../crop/crop.model.js";

export interface BatchQuery {
  search?: string;
  district?: string;
  cropId?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
  page: number;
  limit: number;
}

export const getOpenBatches = async (params: BatchQuery) => {
  const { search, district, cropId, minPrice, maxPrice, sort, page, limit } = params;

  const filter: Record<string, unknown> = {
    status: "open",
    availableKg: { $gt: 0 }
  };

  if (district) {
    const escapedDistrict = district.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.district = { $regex: escapedDistrict, $options: "i" };
  }

  if (cropId) {
    if (!mongoose.isValidObjectId(cropId)) {
      throw new Error("INVALID_CROP_ID");
    }
    filter.cropId = new mongoose.Types.ObjectId(cropId);
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    const price: Record<string, number> = {};
    if (minPrice !== undefined) price.$gte = minPrice;
    if (maxPrice !== undefined) price.$lte = maxPrice;
    filter.pricePerKg = price;
  }

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");

    const crops = await Crop.find({
      name: regex,
      isActive: true
    }).select("_id");

    const conditions: Record<string, unknown>[] = [
      { title: regex },
      { district: regex }
    ];

    if (crops.length) {
      conditions.push({
        cropId: { $in: crops.map((crop) => crop._id) }
      });
    }

    filter.$or = conditions;
  }

  const sortOptions: Record<string, Record<string, 1 | -1>> = {
    newest: { createdAt: -1 },
    harvestDate: { harvestDate: 1 },
    priceLow: { pricePerKg: 1 },
    priceHigh: { pricePerKg: -1 }
  };

  const sortBy = sortOptions[sort || "newest"] || sortOptions.newest;
  const skip = (page - 1) * limit;

  const [batches, total] = await Promise.all([
    Batch.find(filter)
      .populate("cropId", "name category image")
      .sort(sortBy)
      .skip(skip)
      .limit(limit),
    Batch.countDocuments(filter)
  ]);

  return {
    batches,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit)
  };
};

export const getOperatorBatches = async (operatorId: string) => {
  return Batch.find({ operatorId })
    .populate("cropId", "name category image")
    .sort({ createdAt: -1 });
};

export const createBatch = async (data: {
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
}) => {
  const crop = await Crop.findOne({
    _id: data.cropId,
    isActive: true
  });

  if (!crop) throw new Error("ACTIVE_CROP_NOT_FOUND");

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
    _id: batchId,
    operatorId
  });

  if (!currentBatch) return { error: "NOT_FOUND" as const };

  const allowed =
    (currentBatch.status === "open" && status === "dispatched") ||
    (currentBatch.status === "dispatched" && status === "delivered");

  if (!allowed) return { error: "INVALID_TRANSITION" as const };

  currentBatch.status = status;
  await currentBatch.save();

  return { data: currentBatch };
};


export const getBatchById = async (batchId: string) => {
  if (!mongoose.isValidObjectId(batchId)) {
    throw new Error("INVALID_BATCH_ID");
  }

  const batch = await Batch.findById(batchId)
    .populate("cropId", "name category image");

  if (!batch) return null;

  const operatorId = String(batch.operatorId);
  const operatorQuery: Record<string, unknown>[] = [
    { id: operatorId }
  ];

  if (mongoose.isValidObjectId(operatorId)) {
    operatorQuery.push({
      _id: new mongoose.Types.ObjectId(operatorId)
    });
  }

  const operator = await mongoose.connection
    .collection("user")
    .findOne(
      { $or: operatorQuery },
      { projection: { name: 1 } }
    );

  return {
    ...batch.toObject(),
    operator: {
      name:
        typeof operator?.name === "string" && operator.name.trim()
          ? operator.name
          : "Verified Operator"
    }
  };
};
