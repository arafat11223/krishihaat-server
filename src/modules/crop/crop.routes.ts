import { Router } from "express";
import {
  verifyToken,
  verifyAdmin
} from "../../middlewares/auth.middleware.js";

import {
  listCrops,
  listAllCropsForAdmin,
  addCrop,
  editCrop,
  removeCrop
} from "./crop.controller.js";

const router = Router();

// Admin: Get all crops, including inactive crops
router.get("/admin", verifyToken, verifyAdmin, listAllCropsForAdmin);
// Public: Get active crops
router.get("/", listCrops);

// Admin only: Create crop
router.post("/", verifyToken, verifyAdmin, addCrop);

// Admin only: Update crop
router.patch("/:cropId", verifyToken, verifyAdmin, editCrop);

// Admin only: Deactivate crop
router.delete("/:cropId", verifyToken, verifyAdmin, removeCrop);

export default router;
