import mongoose, { Schema, Document } from "mongoose";

export interface ICrop extends Document {
  name: string;
  category: string;
  description?: string;
  image?: string;
  isActive: boolean;
}

const cropSchema = new Schema<ICrop>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },
    category: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      trim: true
    },
    image: {
      type: String
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

const Crop = mongoose.model<ICrop>("Crop", cropSchema);

export default Crop;
