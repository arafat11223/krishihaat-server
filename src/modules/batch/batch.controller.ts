import type { Request, Response } from "express";
import mongoose from "mongoose";
import {
  getOpenBatches,
  getBatchById,
  getOperatorBatches,
  createBatch,
  changeBatchStatus
} from "./batch.service.js";
import type { AuthenticatedRequest } from "../../middlewares/auth.middleware.js";

export const listBatches = async (req: Request, res: Response) => {
  try {
    const parsedPage = Number(req.query.page);
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const limit = 9;

    const search = String(req.query.search || "").trim();
    const district = String(req.query.district || "").trim();
    const cropId = req.query.cropId ? String(req.query.cropId) : undefined;
    const sort = String(req.query.sort || "newest");

    const minPrice = req.query.minPrice !== undefined
      ? Number(req.query.minPrice)
      : undefined;

    const maxPrice = req.query.maxPrice !== undefined
      ? Number(req.query.maxPrice)
      : undefined;

    if (
      (minPrice !== undefined && (!Number.isFinite(minPrice) || minPrice < 0)) ||
      (maxPrice !== undefined && (!Number.isFinite(maxPrice) || maxPrice < 0)) ||
      (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid price range."
      });
      return;
    }

    const result = await getOpenBatches({
      search,
      district,
      cropId,
      minPrice,
      maxPrice,
      sort,
      page,
      limit
    });

    res.status(200).json({
      success: true,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      data: result.batches
    });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_CROP_ID") {
      res.status(400).json({
        success: false,
        message: "Invalid crop ID."
      });
      return;
    }

    console.error("Batch listing error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve batches."
    });
  }
};

export const getBatchDetails = async (req: Request, res: Response) => {
  try {
    const batchId = Array.isArray(req.params.batchId)
      ? req.params.batchId[0]
      : req.params.batchId;

    if (!batchId || !mongoose.isValidObjectId(batchId)) {
      res.status(400).json({
        success: false,
        message: "Invalid batch ID."
      });
      return;
    }

    const batch = await getBatchById(batchId);

    if (!batch) {
      res.status(404).json({
        success: false,
        message: "Harvest batch not found."
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: batch
    });
  } catch (error) {
    console.error("Batch details error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve batch details."
    });
  }
};

export const listMyBatches = async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).authUser;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required."
      });
      return;
    }

    const batches = await getOperatorBatches(user.id);

    res.status(200).json({
      success: true,
      total: batches.length,
      data: batches
    });
  } catch (error) {
    console.error("Operator batch listing error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve your batches."
    });
  }
};

export const addBatch = async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).authUser;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required."
      });
      return;
    }

    const {
      title,
      cropId,
      district,
      harvestDate,
      totalKg,
      pricePerKg,
      minimumOrderKg,
      deliveryCharge,
      description,
      image
    } = req.body;

    if (
      typeof title !== "string" || !title.trim() ||
      typeof cropId !== "string" || !mongoose.isValidObjectId(cropId) ||
      typeof district !== "string" || !district.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Valid title, crop ID and district are required."
      });
      return;
    }

    const parsedDate = new Date(harvestDate);

    if (
      typeof harvestDate !== "string" ||
      !Number.isFinite(parsedDate.getTime())
    ) {
      res.status(400).json({
        success: false,
        message: "A valid harvest date is required."
      });
      return;
    }

    if (
      typeof totalKg !== "number" ||
      !Number.isFinite(totalKg) || totalKg <= 0 ||
      typeof pricePerKg !== "number" ||
      !Number.isFinite(pricePerKg) || pricePerKg <= 0 ||
      typeof minimumOrderKg !== "number" ||
      !Number.isFinite(minimumOrderKg) ||
      minimumOrderKg <= 0 || minimumOrderKg > totalKg ||
      typeof deliveryCharge !== "number" ||
      !Number.isFinite(deliveryCharge) || deliveryCharge < 0
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid quantity, price, minimum order or delivery charge."
      });
      return;
    }

    if (
      (description !== undefined && typeof description !== "string") ||
      (image !== undefined && typeof image !== "string")
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid description or image."
      });
      return;
    }

    const batch = await createBatch({
      title: title.trim(),
      cropId,
      operatorId: user.id,
      district: district.trim(),
      harvestDate: parsedDate,
      totalKg,
      pricePerKg,
      minimumOrderKg,
      deliveryCharge,
      description,
      image
    });

    res.status(201).json({
      success: true,
      message: "Harvest batch created successfully.",
      data: batch
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ACTIVE_CROP_NOT_FOUND") {
      res.status(400).json({
        success: false,
        message: "Selected crop does not exist or is inactive."
      });
      return;
    }

    console.error("Batch creation error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create batch."
    });
  }
};

export const updateBatchStatus = async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).authUser;
    const batchId = Array.isArray(req.params.batchId)
      ? req.params.batchId[0]
      : req.params.batchId;

    const { status } = req.body;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required."
      });
      return;
    }

    if (!batchId || !mongoose.isValidObjectId(batchId)) {
      res.status(400).json({
        success: false,
        message: "Invalid batch ID."
      });
      return;
    }

    if (status !== "dispatched" && status !== "delivered") {
      res.status(400).json({
        success: false,
        message: "Status must be dispatched or delivered."
      });
      return;
    }

    const result = await changeBatchStatus(
      batchId,
      user.id,
      status
    );

    if (result.error === "NOT_FOUND") {
      res.status(404).json({
        success: false,
        message: "Batch not found or you do not own this batch."
      });
      return;
    }

    if (result.error === "INVALID_TRANSITION") {
      res.status(400).json({
        success: false,
        message: "Invalid batch status transition."
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Batch status updated successfully.",
      data: result.data
    });
  } catch (error) {
    console.error("Batch status update error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update batch status."
    });
  }
};

