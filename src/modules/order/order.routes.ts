import { Router } from "express";
import {
  verifyToken,
  verifyUser
} from "../../middlewares/auth.middleware.js";

import {
  addOrder,
  listMyOrders
} from "./order.controller.js";

const router = Router();

router.post("/", verifyToken, verifyUser, addOrder);
router.get("/mine", verifyToken, verifyUser, listMyOrders);

export default router;
