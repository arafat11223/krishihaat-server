import mongoose, { Schema, Document } from "mongoose";

export type PaymentStatus =
  | "pending"
  | "processing"
  | "validated"
  | "failed"
  | "refund_pending"
  | "refunded";

export interface IPayment extends Document {
  orderId: mongoose.Types.ObjectId;
  transactionId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  gatewayData?: Record<string, unknown>;
}

const paymentSchema = new Schema<IPayment>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true
    },
    transactionId: {
      type: String,
      required: true,
      unique: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: "BDT"
    },
    status: {
      type: String,
      enum: [
        "pending",
        "processing",
        "validated",
        "failed",
        "refund_pending",
        "refunded"
      ],
      default: "pending"
    },
    gatewayData: {
      type: Schema.Types.Mixed
    }
  },
  { timestamps: true }
);

const Payment = mongoose.model<IPayment>("Payment", paymentSchema);

export default Payment;
