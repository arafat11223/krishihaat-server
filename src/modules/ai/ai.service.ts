import Crop from "../crop/crop.model.js";
import Batch from "../batch/batch.model.js";

export const askHarvestAssistant = async (question: string) => {
  const [crops, batches] = await Promise.all([
    Crop.find({ isActive: true }).select("name category").lean(),
    Batch.find({
      status: "open",
      availableKg: { $gt: 0 }
    })
      .populate("cropId", "name category")
      .select("title cropId district harvestDate availableKg pricePerKg minimumOrderKg")
      .sort({ harvestDate: 1 })
      .limit(100)
      .lean()
  ]);

  const normalized = question.toLowerCase().trim();
  const availableBatches = batches.filter(
    (batch: any) => batch.cropId?.name
  );

  const availableCropNames = [
    ...new Set(availableBatches.map((batch: any) => batch.cropId.name))
  ];

  const matchedCrop = crops.find((crop) =>
    normalized.includes(crop.name.toLowerCase())
  );

  const districts = [
    ...new Set(availableBatches.map((batch: any) => batch.district))
  ];

  const matchedDistrict = districts.find((district) =>
    normalized.includes(district.toLowerCase())
  );

  const matchedBatches = availableBatches.filter((batch: any) =>
    (!matchedCrop || batch.cropId?.name === matchedCrop.name) &&
    (!matchedDistrict || batch.district === matchedDistrict)
  );

  const formatBatch = (batch: any) => [
    `Batch: ${batch.title}`,
    `Crop: ${batch.cropId.name}`,
    `District: ${batch.district}`,
    `Price: BDT ${batch.pricePerKg}/kg`,
    `Available stock: ${batch.availableKg} kg`,
    `Minimum order: ${batch.minimumOrderKg} kg`,
    `Harvest date: ${new Date(batch.harvestDate).toLocaleDateString("en-GB")}`
  ].join("\n");

  if (
    normalized.includes("available crop") ||
    normalized.includes("what crops") ||
    normalized.includes("crops are") ||
    normalized.includes("which crop") ||
    normalized.includes("crop list")
  ) {
    return availableCropNames.length
      ? `Currently available crops:\n${availableCropNames.map((name) => `- ${name}`).join("\n")}\n\nTotal available batches: ${availableBatches.length}`
      : "No crops currently have available batches.";
  }

  if (
    normalized.includes("district") ||
    normalized.includes("where")
  ) {
    return districts.length
      ? `Districts with available batches:\n${districts.map((name) => `- ${name}`).join("\n")}`
      : "No districts currently have available batches.";
  }

  if (matchedCrop || matchedDistrict) {
    return matchedBatches.length
      ? `Marketplace results (${matchedBatches.length}):\n\n${matchedBatches.slice(0, 10).map(formatBatch).join("\n\n--------------------\n\n")}`
      : "No available batches match your search.";
  }

  if (
    normalized.includes("price") ||
    normalized.includes("cost") ||
    normalized.includes("stock") ||
    normalized.includes("batch") ||
    normalized.includes("available")
  ) {
    return matchedBatches.length
      ? `Available harvest batches:\n\n${matchedBatches.slice(0, 10).map(formatBatch).join("\n\n--------------------\n\n")}`
      : "No available harvest batches were found.";
  }

  return [
    "Welcome to KrishiHaat Harvest Assistant!",
    "",
    "I can show real marketplace information:",
    "- Available crops",
    "- Crop prices per kg",
    "- Available stock",
    "- Harvest batches",
    "- District-wise availability",
    "",
    "Try asking:",
    "- What crops are currently available?",
    "- Show Potato batches",
    "- What is the price of Rice?",
    "- Which districts have available batches?"
  ].join("\n");
};

