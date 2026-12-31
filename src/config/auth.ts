import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import mongoose from "mongoose";

export const createAuth = () => {
  const database = mongoose.connection.db;

  if (!database) {
    throw new Error("MongoDB must connect before BetterAuth initialization.");
  }

  const secret = process.env.BETTER_AUTH_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must be at least 32 characters.");
  }

  const baseURL =
    process.env.BETTER_AUTH_URL || "http://localhost:5000";

  const isProduction = process.env.NODE_ENV === "production";

  return betterAuth({
    baseURL,
    secret,
    trustedOrigins: [
      process.env.CLIENT_URL || "http://localhost:3000"
    ],

    advanced: {
      crossOriginCookies: {
        enabled: isProduction
      },
      defaultCookieAttributes: {
        sameSite: isProduction ? "none" : "lax",
        secure: isProduction,
        httpOnly: true
      }
    },

    database: mongodbAdapter(database, {
      client: mongoose.connection.getClient()
    }),

    emailAndPassword: {
      enabled: true
    },

    user: {
      additionalFields: {
        role: {
          type: "string",
          required: true,
          defaultValue: "user",
          input: false
        },
        operatorVerified: {
          type: "boolean",
          required: true,
          defaultValue: false,
          input: false
        }
      }
    },

    plugins: [
      jwt({
        jwt: {
          definePayload: ({ user }) => ({
            id: user.id,
            role: user.role,
            operatorVerified: user.operatorVerified
          })
        }
      })
    ]
  });
};