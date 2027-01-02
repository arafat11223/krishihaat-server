import { Router } from "express";
import {
  verifyToken,
  verifyUser,
  verifyOperator
} from "../../middlewares/auth.middleware.js";

import {
  addOrder,
  listMyOrders,
  listOperatorBatchOrders
} from "./order.controller.js";

const router = Router();

router.post("/", verifyToken, verifyUser, addOrder);
router.get("/mine", verifyToken, verifyUser, listMyOrders);
router.get("/operator/batch-orders", verifyToken, verifyOperator, listOperatorBatchOrders);

export default router;
