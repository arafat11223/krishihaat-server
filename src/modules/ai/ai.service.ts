import Crop from "../crop/crop.model.js";
import Batch from "../batch/batch.model.js";

const MODEL = "gemini-3.8-flash";

export const askHarvestAssistant = async (question: string) => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }

  const [crops, batches] = await Promise.all([
    Crop.find({ isActive: true })
      .select("name category description")
      .lean(),
    Batch.find({
      status: "open",
      availableKg: { $gt: 0 }
    })
      .populate("cropId", "name category")
      .select("title cropId district harvestDate availableKg pricePerKg minimumOrderKg")
      .sort({ harvestDate: 1 })
      .limit(30)
      .lean()
  ]);

  const marketplaceContext = {
    activeCrops: crops,
    availableBatches: batches.map((batch: any) => ({
      title: batch.title,
      crop: batch.cropId?.name || "Unknown",
      district: batch.district,
      harvestDate: batch.harvestDate,
      availableKg: batch.availableKg,
      pricePerKg: batch.pricePerKg,
      minimumOrderKg: batch.minimumOrderKg
    }))
  };

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: [
              "You are KrishiHaat Harvest Assistant for a Bangladesh agricultural marketplace.",
              "Answer clearly and helpfully. Prefer Bangla when the user writes Bangla and English when the user writes English.",
              "Use the supplied marketplace data for crop and batch availability, prices, districts, and quantities.",
              "Never invent a crop, batch, price, stock quantity, or harvest date.",
              "If requested information is not present, clearly say it is unavailable in the current marketplace data.",
              "You may provide general agricultural information, but distinguish general guidance from verified marketplace data.",
              "Keep answers concise and practical."
            ].join(" ")
          }]
        },
        contents: [{
          role: "user",
          parts: [{
            text: `Marketplace data:\n${JSON.stringify(marketplaceContext)}\n\nUser question:\n${question}`
          }]
        }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 800
        }
      }),
      signal: AbortSignal.timeout(30000)
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    console.error("Gemini API error:", response.status, errorBody);
    throw new Error("GEMINI_API_REQUEST_FAILED");
  }

  const result = await response.json() as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const answer = result.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();

  if (!answer) {
    throw new Error("EMPTY_AI_RESPONSE");
  }

  return answer;
};
