import { Router } from "express";
import mongoose from "mongoose";
import { verifyToken, verifyAdmin } from "../../middlewares/auth.middleware.js";
import Batch from "../batch/batch.model.js";
import Crop from "../crop/crop.model.js";
import Order from "../order/order.model.js";
import Payment from "../payment/payment.model.js";

const router = Router();

const getUsers = () => {
  const database = mongoose.connection.db;
  if (!database) throw new Error("Database unavailable.");
  return database.collection("user");
};

const allowedPaymentStatuses = [
  "pending",
  "processing",
  "validated",
  "failed",
  "refund_pending",
  "refunded"
];

const allowedBatchStatuses = [
  "open",
  "sold_out",
  "dispatched",
  "delivered",
  "cancelled"
];

// Admin dashboard statistics and revenue chart
router.get("/stats", verifyToken, verifyAdmin, async (_req, res) => {
  try {
    const users = getUsers();
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 5);
    startDate.setDate(1);
    startDate.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      totalBuyers,
      totalOperators,
      totalVerifiedOperators,
      totalCrops,
      activeCrops,
      totalBatches,
      openBatches,
      soldOutBatches,
      totalOrders,
      pendingOrders,
      paidOrders,
      totalPayments,
      validatedPayments,
      revenueResult,
      monthlyRevenue
    ] = await Promise.all([
      users.countDocuments({}),
      users.countDocuments({ role: "user" }),
      users.countDocuments({ role: "operator" }),
      users.countDocuments({ role: "operator", operatorVerified: true }),
      Crop.countDocuments({}),
      Crop.countDocuments({ isActive: true }),
      Batch.countDocuments({}),
      Batch.countDocuments({ status: "open" }),
      Batch.countDocuments({ status: "sold_out" }),
      Order.countDocuments({}),
      Order.countDocuments({ paymentStatus: "pending" }),
      Order.countDocuments({ paymentStatus: "paid" }),
      Payment.countDocuments({}),
      Payment.countDocuments({ status: "validated" }),
      Payment.aggregate([
        { $match: { status: "validated" } },
        { $group: { _id: null, total: { $sum: "$amount" } } }
      ]),
      Payment.aggregate([
        {
          $match: {
            status: "validated",
            updatedAt: { $gte: startDate }
          }
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$updatedAt",
                timezone: "Asia/Dhaka"
              }
            },
            revenue: { $sum: "$amount" },
            transactions: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ])
    ]);

    res.status(200).json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          buyers: totalBuyers,
          operators: totalOperators,
          verifiedOperators: totalVerifiedOperators
        },
        crops: {
          total: totalCrops,
          active: activeCrops
        },
        batches: {
          total: totalBatches,
          open: openBatches,
          soldOut: soldOutBatches
        },
        orders: {
          total: totalOrders,
          pending: pendingOrders,
          paid: paidOrders
        },
        payments: {
          total: totalPayments,
          validated: validatedPayments,
          revenue: revenueResult[0]?.total || 0
        },
        monthlyRevenue
      }
    });
  } catch (error) {
    console.error("Admin statistics error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve dashboard statistics."
    });
  }
});

// All batches with pagination and filtering
router.get("/batches", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const pageValue = Number(req.query.page || 1);
    const limitValue = Number(req.query.limit || 10);

    const page = Number.isInteger(pageValue) && pageValue > 0
      ? pageValue
      : 1;

    const limit = Number.isInteger(limitValue) && limitValue > 0
      ? Math.min(limitValue, 100)
      : 10;

    const filter: Record<string, unknown> = {};

    const status = String(req.query.status || "").trim();
    const search = String(req.query.search || "").trim();

    if (status && allowedBatchStatuses.includes(status)) {
      filter.status = status;
    } else if (status) {
      res.status(400).json({
        success: false,
        message: "Invalid batch status."
      });
      return;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [
        { title: regex },
        { district: regex },
        { operatorId: regex }
      ];
    }

    const [batches, total] = await Promise.all([
      Batch.find(filter)
        .populate("cropId", "name category")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Batch.countDocuments(filter)
    ]);

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: batches
    });
  } catch (error) {
    console.error("Admin batch listing error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve batches."
    });
  }
});

// Safe transaction history: never expose gatewayData or credentials
router.get("/transactions", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const pageValue = Number(req.query.page || 1);
    const limitValue = Number(req.query.limit || 10);

    const page = Number.isInteger(pageValue) && pageValue > 0
      ? pageValue
      : 1;

    const limit = Number.isInteger(limitValue) && limitValue > 0
      ? Math.min(limitValue, 100)
      : 10;

    const status = String(req.query.status || "").trim();
    const filter: Record<string, unknown> = {};

    if (status) {
      if (!allowedPaymentStatuses.includes(status)) {
        res.status(400).json({
          success: false,
          message: "Invalid payment status."
        });
        return;
      }
      filter.status = status;
    }

    const [payments, total, revenueResult] = await Promise.all([
      Payment.find(filter)
        .select("orderId transactionId amount currency status createdAt updatedAt")
        .populate({
          path: "orderId",
          select: "buyerId batchId quantityKg totalAmount status paymentStatus"
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Payment.countDocuments(filter),
      Payment.aggregate([
        { $match: { status: "validated" } },
        { $group: { _id: null, total: { $sum: "$amount" } } }
      ])
    ]);

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      totalValidatedRevenue: revenueResult[0]?.total || 0,
      data: payments
    });
  } catch (error) {
    console.error("Admin transaction listing error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve transactions."
    });
  }
});

export default router;
