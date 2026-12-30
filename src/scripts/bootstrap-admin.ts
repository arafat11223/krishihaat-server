import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";

const bootstrapAdmin = async (): Promise<void> => {
  const email = process.argv[2]?.trim().toLowerCase();

  if (!email) {
    throw new Error("Please provide an existing account email.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Invalid email address.");
  }

  await connectDB();

  const database = mongoose.connection.db;

  if (!database) {
    throw new Error("MongoDB database connection is unavailable.");
  }

  // BetterAuth MongoDB user collection
  const users = database.collection("user");

  const result = await users.updateOne(
    { email },
    {
      $set: {
        role: "admin",
        operatorVerified: false
      }
    }
  );

  if (result.matchedCount !== 1) {
    throw new Error(
      "No existing account found with this email. Register first."
    );
  }

  console.log("Admin account configured successfully.");
  console.log(`Admin email: ${email}`);
  console.log("Role: admin");
  console.log("Operator verification: false");
};

bootstrapAdmin()
  .catch((error: unknown) => {
    console.error("Admin bootstrap failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
