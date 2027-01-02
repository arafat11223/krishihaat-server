import type { Request, Response } from "express";
import mongoose from "mongoose";
import {
  getActiveCrops,
  getAllCropsForAdmin,
  createCrop,
  updateCrop,
  deactivateCrop
} from "./crop.service.js";

const getId = (value: string | string[] | undefined) => {
  return Array.isArray(value) ? value[0] : value;
};

export const listCrops = async (_req: Request, res: Response) => {
  try {
    const crops = await getActiveCrops();

    res.status(200).json({
      success: true,
      total: crops.length,
      data: crops
    });
  } catch (error) {
    console.error("Crop listing error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve crops."
    });
  }
};

export const addCrop = async (req: Request, res: Response) => {
  try {
    const { name, category, description, image } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof category !== "string" ||
      !category.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Crop name and category are required."
      });
      return;
    }

    const crop = await createCrop({
      name: name.trim(),
      category: category.trim(),
      description:
        typeof description === "string" ? description.trim() : undefined,
      image: typeof image === "string" ? image.trim() : undefined
    });

    res.status(201).json({
      success: true,
      message: "Crop created successfully.",
      data: crop
    });
  } catch (error) {
    console.error("Crop creation error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create crop."
    });
  }
};

export const editCrop = async (req: Request, res: Response) => {
  try {
    const cropId = getId(req.params.cropId);

    if (!cropId || !mongoose.isValidObjectId(cropId)) {
      res.status(400).json({
        success: false,
        message: "Invalid crop ID."
      });
      return;
    }

    const { name, category, description, image, isActive } = req.body;
    const data: Record<string, unknown> = {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        res.status(400).json({
          success: false,
          message: "Crop name must be a non-empty string."
        });
        return;
      }
      data.name = name.trim();
    }

    if (category !== undefined) {
      if (typeof category !== "string" || !category.trim()) {
        res.status(400).json({
          success: false,
          message: "Crop category must be a non-empty string."
        });
        return;
      }
      data.category = category.trim();
    }

    if (description !== undefined) {
      if (typeof description !== "string") {
        res.status(400).json({
          success: false,
          message: "Invalid description."
        });
        return;
      }
      data.description = description.trim();
    }

    if (image !== undefined) {
      if (typeof image !== "string") {
        res.status(400).json({
          success: false,
          message: "Invalid image."
        });
        return;
      }
      data.image = image.trim();
    }

    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        res.status(400).json({
          success: false,
          message: "isActive must be a boolean."
        });
        return;
      }
      data.isActive = isActive;
    }

    if (Object.keys(data).length === 0) {
      res.status(400).json({
        success: false,
        message: "No valid fields provided for update."
      });
      return;
    }

    const crop = await updateCrop(cropId, data);

    if (!crop) {
      res.status(404).json({
        success: false,
        message: "Crop not found."
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Crop updated successfully.",
      data: crop
    });
  } catch (error) {
    console.error("Crop update error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update crop."
    });
  }
};

export const removeCrop = async (req: Request, res: Response) => {
  try {
    const cropId = getId(req.params.cropId);

    if (!cropId || !mongoose.isValidObjectId(cropId)) {
      res.status(400).json({
        success: false,
        message: "Invalid crop ID."
      });
      return;
    }

    const crop = await deactivateCrop(cropId);

    if (!crop) {
      res.status(404).json({
        success: false,
        message: "Crop not found."
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Crop deactivated successfully."
    });
  } catch (error) {
    console.error("Crop deactivation error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to deactivate crop."
    });
  }
};


export const listAllCropsForAdmin = async (_req: Request, res: Response) => {
  try {
    const crops = await getAllCropsForAdmin();

    res.status(200).json({
      success: true,
      total: crops.length,
      data: crops
    });
  } catch (error) {
    console.error("Admin crop listing error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve crops."
    });
  }
};
