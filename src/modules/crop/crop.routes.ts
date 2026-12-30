import { Router } from "express";
import {
  verifyToken,
  verifyAdmin
} from "../../middlewares/auth.middleware.js";

import {
  listCrops,
  addCrop,
  editCrop,
  removeCrop
} from "./crop.controller.js";

const router = Router();

// Public: Get active crops
router.get("/", listCrops);

// Admin only: Create crop
router.post("/", verifyToken, verifyAdmin, addCrop);

// Admin only: Update crop
router.patch("/:cropId", verifyToken, verifyAdmin, editCrop);

// Admin only: Deactivate crop
router.delete("/:cropId", verifyToken, verifyAdmin, removeCrop);

export default router;
