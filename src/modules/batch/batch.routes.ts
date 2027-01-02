import { Router } from "express";
import {
  verifyToken,
  verifyOperator
} from "../../middlewares/auth.middleware.js";

import {
  listBatches,
  getBatchDetails,
  listMyBatches,
  addBatch,
  updateBatchStatus
} from "./batch.controller.js";

const router = Router();

router.get("/", listBatches);
router.get("/mine", verifyToken, verifyOperator, listMyBatches);
router.get("/:batchId", getBatchDetails);

router.post("/", verifyToken, verifyOperator, addBatch);

router.patch(
  "/:batchId/status",
  verifyToken,
  verifyOperator,
  updateBatchStatus
);

export default router;