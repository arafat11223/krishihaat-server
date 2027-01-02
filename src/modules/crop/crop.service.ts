import Crop from "./crop.model.js";

export const getActiveCrops = async () => {
  return Crop.find({ isActive: true }).sort({ name: 1 });
};

export const createCrop = async (data: {
  name: string;
  category: string;
  description?: string;
  image?: string;
}) => {
  return Crop.create(data);
};

export const updateCrop = async (
  cropId: string,
  data: Record<string, unknown>
) => {
  return Crop.findByIdAndUpdate(
    cropId,
    { $set: data },
    { new: true, runValidators: true }
  );
};

export const deactivateCrop = async (cropId: string) => {
  return Crop.findByIdAndUpdate(
    cropId,
    { $set: { isActive: false } },
    { new: true }
  );
};


export const getAllCropsForAdmin = async () => {
  return Crop.find({}).sort({ name: 1 });
};
