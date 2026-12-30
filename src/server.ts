import "dotenv/config";

import { createApp } from "./app.js";
import { createAuth } from "./config/auth.js";
import connectDB from "./config/db.js";

const PORT = Number(process.env.PORT) || 5000;

const startServer = async (): Promise<void> => {
  await connectDB();

  const auth = createAuth();
  const app = createApp(auth);

  app.listen(PORT, () => {
    console.log(`KrishiHaat server running on port ${PORT}`);
  });
};

startServer().catch((error) => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
