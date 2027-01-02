import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import Crop from "../modules/crop/crop.model.js";
import Batch from "../modules/batch/batch.model.js";
import Order from "../modules/order/order.model.js";
import Payment from "../modules/payment/payment.model.js";

try {
  await connectDB();

  const db = mongoose.connection.db;
  if (!db) throw new Error("Database unavailable");

  const users = db.collection("user");

  const [
    verifiedOperators,
    buyers,
    admins,
    crops,
    activeCrops,
    totalBatches,
    openBatches,
    soldOutBatches,
    otherBatches,
    totalOrders,
    paidOrders,
    pendingOrders,
    totalPayments,
    validatedPayments
  ] = await Promise.all([
    users.countDocuments({ role: "operator", operatorVerified: true }),
    users.countDocuments({ role: "user" }),
    users.countDocuments({ role: "admin" }),
    Crop.countDocuments(),
    Crop.countDocuments({ isActive: true }),
    Batch.countDocuments(),
    Batch.countDocuments({ status: "open" }),
    Batch.countDocuments({ status: "sold_out" }),
    Batch.countDocuments({ status: { $in: ["dispatched", "delivered", "cancelled"] } }),
    Order.countDocuments(),
    Order.countDocuments({ paymentStatus: "paid" }),
    Order.countDocuments({ paymentStatus: "pending" }),
    Payment.countDocuments(),
    Payment.countDocuments({ status: "validated" })
  ]);

  console.log("\n========== KRISHIHAAT DATABASE AUDIT ==========");
  console.log({
    verifiedOperators,
    buyers,
    admins,
    crops,
    activeCrops,
    totalBatches,
    openBatches,
    soldOutBatches,
    otherBatches,
    totalOrders,
    paidOrders,
    pendingOrders,
    totalPayments,
    validatedPayments
  });
} catch (error) {
  console.error("Audit failed:", error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

