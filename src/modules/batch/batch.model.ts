import mongoose, { Schema, Document } from "mongoose";

export type BatchStatus = "open" | "sold_out" | "dispatched" | "delivered" | "cancelled";

export interface IBatch extends Document {
  title: string;
  cropId: mongoose.Types.ObjectId;
  operatorId: string;
  district: string;
  harvestDate: Date;
  totalKg: number;
  availableKg: number;
  pricePerKg: number;
  minimumOrderKg: number;
  deliveryCharge: number;
  status: BatchStatus;
  description?: string;
  image?: string;
}

const batchSchema = new Schema<IBatch>(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    cropId: {
      type: Schema.Types.ObjectId,
      ref: "Crop",
      required: true
    },
    operatorId: {
      type: String,
      required: true,
      index: true
    },
    district: {
      type: String,
      required: true,
      trim: true
    },
    harvestDate: {
      type: Date,
      required: true
    },
    totalKg: {
      type: Number,
      required: true,
      min: 1
    },
    availableKg: {
      type: Number,
      required: true,
      min: 0
    },
    pricePerKg: {
      type: Number,
      required: true,
      min: 0
    },
    minimumOrderKg: {
      type: Number,
      required: true,
      min: 1
    },
    deliveryCharge: {
      type: Number,
      required: true,
      min: 0,
      default: 0
    },
    status: {
      type: String,
      enum: ["open", "sold_out", "dispatched", "delivered", "cancelled"],
      default: "open"
    },
    description: {
      type: String
    },
    image: {
      type: String
    }
  },
  { timestamps: true }
);

batchSchema.index({ status: 1, harvestDate: 1 });
batchSchema.index({ district: 1, pricePerKg: 1 });

const Batch = mongoose.model<IBatch>("Batch", batchSchema);

export default Batch;
