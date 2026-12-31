import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import Crop from "../modules/crop/crop.model.js";
import Batch from "../modules/batch/batch.model.js";
import Order from "../modules/order/order.model.js";
import Payment from "../modules/payment/payment.model.js";

const seed = async () => {
  await connectDB();

  const database = mongoose.connection.db;
  if (!database) throw new Error("Database unavailable");

  const users = database.collection("user");

  const operator = await users.findOne({
    role: "operator",
    operatorVerified: true
  });

  const buyer = await users.findOne({
    role: "user"
  });

  if (!operator || !buyer) {
    throw new Error("Verified operator or buyer account not found.");
  }

  const operatorId = String(operator.id ?? operator._id);
  const buyerId = String(buyer.id ?? buyer._id);

  console.log("Using existing verified operator and buyer.");

  const cropData = [
    ["Rice", "Grains", "Fresh local rice"],
    ["Potato", "Vegetables", "Fresh farm potatoes"],
    ["Tomato", "Vegetables", "Fresh ripe tomatoes"],
    ["Onion", "Vegetables", "Quality local onions"],
    ["Mango", "Fruits", "Seasonal fresh mangoes"],
    ["Banana", "Fruits", "Fresh bananas"],
    ["Brinjal", "Vegetables", "Fresh local brinjal"],
    ["Cucumber", "Vegetables", "Fresh green cucumber"]
  ];

  const crops = [];

  for (const [name, category, description] of cropData) {
    const crop = await Crop.findOneAndUpdate(
      { name },
      {
        $set: {
          category,
          description,
          isActive: true
        }
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    crops.push(crop);
  }

  const districts = [
    "Chattogram", "Dhaka", "Cumilla", "Rajshahi", "Rangpur",
    "Bogura", "Jashore", "Sylhet", "Khulna", "Mymensingh"
  ];

  const batchData = [
    [0, "Fresh Rice Harvest", 100, 90, 55],
    [1, "Premium Potato Batch", 150, 150, 30],
    [2, "Fresh Tomato Collection", 80, 80, 45],
    [3, "Local Onion Harvest", 120, 120, 65],
    [4, "Seasonal Mango Batch", 90, 90, 100],
    [5, "Fresh Banana Collection", 110, 110, 40],
    [6, "Organic Brinjal Harvest", 75, 75, 50],
    [7, "Green Cucumber Batch", 95, 95, 35],
    [0, "Premium Rice Collection", 200, 200, 58],
    [2, "Farm Fresh Tomato Batch", 100, 100, 42]
  ] as const;

  const batches = [];

  for (let i = 0; i < batchData.length; i++) {
    const [cropIndex, title, totalKg, availableKg, price] = batchData[i];

    const batch = await Batch.findOneAndUpdate(
      { title: `KH-DEMO-${title}` },
      {
        $set: {
          title: `KH-DEMO-${title}`,
          cropId: crops[cropIndex]._id,
          operatorId,
          district: districts[i],
          harvestDate: new Date(Date.UTC(2027, 0, 5 + i)),
          totalKg,
          availableKg,
          pricePerKg: price,
          minimumOrderKg: 5,
          deliveryCharge: 60,
          status: "open",
          description: "Demo harvest batch for KrishiHaat testing."
        }
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    batches.push(batch);
  }

  const paidOrderId = new mongoose.Types.ObjectId(
    "6f0000000000000000000001"
  );

  const pendingOrderId = new mongoose.Types.ObjectId(
    "6f0000000000000000000002"
  );

  await Order.findOneAndUpdate(
    { _id: paidOrderId },
    {
      $set: {
        batchId: batches[0]._id,
        buyerId,
        quantityKg: 10,
        unitPrice: 55,
        subtotal: 550,
        deliveryCharge: 60,
        totalAmount: 610,
        status: "confirmed",
        paymentStatus: "paid"
      }
    },
    { upsert: true, returnDocument: "after" }
  );

  await Payment.findOneAndUpdate(
    { transactionId: "KH-DEMO-PAID-001" },
    {
      $set: {
        orderId: paidOrderId,
        amount: 610,
        currency: "BDT",
        status: "validated",
        gatewayData: { demo: true, note: "Seeded demo payment; not a real gateway transaction." }
      }
    },
    { upsert: true, returnDocument: "after" }
  );

  await Order.findOneAndUpdate(
    { _id: pendingOrderId },
    {
      $set: {
        batchId: batches[1]._id,
        buyerId,
        quantityKg: 5,
        unitPrice: 30,
        subtotal: 150,
        deliveryCharge: 60,
        totalAmount: 210,
        status: "pending",
        paymentStatus: "pending"
      }
    },
    { upsert: true, returnDocument: "after" }
  );

  await Payment.findOneAndUpdate(
    { transactionId: "KH-DEMO-PENDING-001" },
    {
      $set: {
        orderId: pendingOrderId,
        amount: 210,
        currency: "BDT",
        status: "pending",
        gatewayData: { demo: true }
      }
    },
    { upsert: true, returnDocument: "after" }
  );

  console.log("\n--- SEED SUMMARY ---");
  console.log("Crops:", await Crop.countDocuments());
  console.log("Demo batches:", await Batch.countDocuments({
    title: /^KH-DEMO-/
  }));
  console.log("Demo orders:", await Order.countDocuments({
    _id: { $in: [paidOrderId, pendingOrderId] }
  }));
  console.log("Demo payments:", await Payment.countDocuments({
    transactionId: /^KH-DEMO-/
  }));
  console.log("Seed completed successfully.");
};

seed()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

