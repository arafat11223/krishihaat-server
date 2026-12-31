import { Router } from "express";
import {
  initiatePayment,
  paymentSuccess,
  paymentFail,
  paymentCancel,
  paymentIpn
} from "./payment.controller.js";
import {
  verifyToken,
  verifyUser
} from "../../middlewares/auth.middleware.js";

const router = Router();

router.post(
  "/:orderId/initiate",
  verifyToken,
  verifyUser,
  initiatePayment
);

router.post("/success", paymentSuccess);
router.post("/fail", paymentFail);
router.post("/cancel", paymentCancel);
router.post("/ipn", paymentIpn);

export default router;
