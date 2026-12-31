import { Router } from "express";
import mongoose from "mongoose";
import { verifyToken, verifyAdmin } from "../../middlewares/auth.middleware.js";

const router = Router();

const getUsersCollection = () => {
  const database = mongoose.connection.db;

  if (!database) {
    throw new Error("Database connection is unavailable.");
  }

  return database.collection("user");
};

const getUserId = (value: string | string[] | undefined): string | undefined => {
  return Array.isArray(value) ? value[0] : value;
};


// Get registered buyers for admin management
router.get(
  "/buyers",
  verifyToken,
  verifyAdmin,
  async (_req, res) => {
    try {
      const users = getUsersCollection();

      const buyers = await users.find(
        { role: "user" },
        {
          projection: {
            name: 1,
            email: 1,
            role: 1,
            createdAt: 1
          }
        }
      ).sort({ createdAt: -1 }).limit(100).toArray();

      res.status(200).json({
        success: true,
        total: buyers.length,
        data: buyers
      });
    } catch (error) {
      console.error("Buyer list error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to retrieve buyers."
      });
    }
  }
);

// Get pending operators
router.get(
  "/operators/pending",
  verifyToken,
  verifyAdmin,
  async (_req, res) => {
    try {
      const users = getUsersCollection();

      const pendingOperators = await users.find(
        {
          role: "operator",
          operatorVerified: false
        },
        {
          projection: {
            name: 1,
            email: 1,
            role: 1,
            operatorVerified: 1,
            createdAt: 1
          }
        }
      ).toArray();

      res.status(200).json({
        success: true,
        total: pendingOperators.length,
        data: pendingOperators
      });
    } catch (error) {
      console.error("Pending operators error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to retrieve pending operators."
      });
    }
  }
);

// Assign buyer as an unverified operator
router.patch(
  "/operators/:userId/assign",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const userId = getUserId(req.params.userId);

      if (!userId || !mongoose.isValidObjectId(userId)) {
        res.status(400).json({
          success: false,
          message: "Invalid user ID."
        });
        return;
      }

      const users = getUsersCollection();

      const result = await users.updateOne(
        {
          _id: new mongoose.Types.ObjectId(userId),
          role: "user"
        },
        {
          $set: {
            role: "operator",
            operatorVerified: false
          }
        }
      );

      if (result.matchedCount === 0) {
        res.status(404).json({
          success: false,
          message: "Buyer not found or account is not eligible."
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Operator role assigned. Verification is pending."
      });
    } catch (error) {
      console.error("Operator assignment error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to assign operator role."
      });
    }
  }
);

// Approve pending operator
router.patch(
  "/operators/:userId/approve",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const userId = getUserId(req.params.userId);

      if (!userId || !mongoose.isValidObjectId(userId)) {
        res.status(400).json({
          success: false,
          message: "Invalid user ID."
        });
        return;
      }

      const users = getUsersCollection();

      const result = await users.updateOne(
        {
          _id: new mongoose.Types.ObjectId(userId),
          role: "operator",
          operatorVerified: false
        },
        {
          $set: {
            operatorVerified: true
          }
        }
      );

      if (result.matchedCount === 0) {
        res.status(404).json({
          success: false,
          message: "Pending operator not found."
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Operator verified successfully."
      });
    } catch (error) {
      console.error("Operator approval error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to approve operator."
      });
    }
  }
);

export default router;

