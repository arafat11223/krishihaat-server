import { Router } from "express";
import {
  verifyToken,
  verifyOperator
} from "../../middlewares/auth.middleware.js";

import {
  listBatches,
  listMyBatches,
  addBatch,
  updateBatchStatus
} from "./batch.controller.js";

const router = Router();

// Public: Browse open batches
router.get("/", listBatches);

// Verified operator: Own batches
router.get("/mine", verifyToken, verifyOperator, listMyBatches);

// Verified operator: Create batch
router.post("/", verifyToken, verifyOperator, addBatch);

// Verified operator: Update own batch status
router.patch(
  "/:batchId/status",
  verifyToken,
  verifyOperator,
  updateBatchStatus
);

export default router;
