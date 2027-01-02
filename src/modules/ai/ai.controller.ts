import type { Request, Response } from "express";
import { askHarvestAssistant } from "./ai.service.js";

export const askAssistant = async (req: Request, res: Response) => {
  try {
    const question =
      typeof req.body?.question === "string"
        ? req.body.question.trim()
        : "";

    if (!question || question.length > 1000) {
      res.status(400).json({
        success: false,
        message: "Question is required and must be under 1000 characters."
      });
      return;
    }

    const answer = await askHarvestAssistant(question);

    res.status(200).json({
      success: true,
      data: { answer }
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";

    if (code === "GEMINI_API_KEY_MISSING") {
      res.status(503).json({
        success: false,
        message: "Harvest Assistant is not configured yet."
      });
      return;
    }

    if (code === "GEMINI_API_REQUEST_FAILED") {
      res.status(502).json({
        success: false,
        message: "AI service is temporarily unavailable. Please try again."
      });
      return;
    }

    if (code === "EMPTY_AI_RESPONSE") {
      res.status(502).json({
        success: false,
        message: "The assistant could not generate an answer. Please try again."
      });
      return;
    }

    console.error("Harvest Assistant error:", error);
    res.status(500).json({
      success: false,
      message: "Something went wrong. Please try again."
    });
  }
};
