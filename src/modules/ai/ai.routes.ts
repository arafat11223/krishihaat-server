import { Router } from "express";
import { askAssistant } from "./ai.controller.js";

const router = Router();

router.post("/ask", askAssistant);

export default router;
