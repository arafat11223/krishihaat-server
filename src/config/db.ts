import mongoose from "mongoose";
import * as dns from "node:dns";

const connectDB = async (): Promise<void> => {
  try {
    // Local development DNS workaround
    if (process.env.NODE_ENV !== "production") {
      dns.setServers(["8.8.8.8", "8.8.4.4"]);
    }

    const mongoUri = process.env.MONGODB_URI;

    if (!mongoUri) {
      throw new Error("MONGODB_URI is missing");
    }

    await mongoose.connect(mongoUri);

    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    process.exit(1);
  }
};

export default connectDB;
