import type { Request, Response, NextFunction, RequestHandler } from "express";
import mongoose from "mongoose";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { JWTPayload } from "jose";

export interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    role: string;
    operatorVerified: boolean;
  };
}

const baseURL =
  process.env.BETTER_AUTH_URL || "http://localhost:5000";

const JWKS = createRemoteJWKSet(
  new URL(`${baseURL}/api/auth/jwks`)
);

export const verifyToken: RequestHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication token is required."
    });
    return;
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    res.status(401).json({
      success: false,
      message: "Invalid authentication token."
    });
    return;
  }

  let payload: JWTPayload;

  try {
    ({ payload } = await jwtVerify(token, JWKS, {
      issuer: baseURL,
      audience: baseURL
    }));
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token."
    });
    return;
  }

  if (
    typeof payload.sub !== "string" ||
    !mongoose.isValidObjectId(payload.sub)
  ) {
    res.status(401).json({
      success: false,
      message: "Invalid token payload."
    });
    return;
  }

  try {
    const database = mongoose.connection.db;

    if (!database) {
      res.status(500).json({
        success: false,
        message: "Authentication service is temporarily unavailable."
      });
      return;
    }

    // Read current role and verification status from MongoDB.
    const user = await database.collection("user").findOne(
      { _id: new mongoose.Types.ObjectId(payload.sub) },
      { projection: { role: 1, operatorVerified: 1 } }
    );

    if (!user || typeof user.role !== "string") {
      res.status(401).json({
        success: false,
        message: "User account is not available."
      });
      return;
    }

    (req as AuthenticatedRequest).authUser = {
      id: payload.sub,
      role: user.role,
      operatorVerified: user.operatorVerified === true
    };

    next();
  } catch (error) {
    console.error("Authentication user lookup failed:", error);

    res.status(500).json({
      success: false,
      message: "Authentication service is temporarily unavailable."
    });
  }
};

const requireRole = (role: string): RequestHandler => {
  return (req, res, next) => {
    const user = (req as AuthenticatedRequest).authUser;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Unauthorized."
      });
      return;
    }

    if (user.role !== role) {
      res.status(403).json({
        success: false,
        message: "Access forbidden."
      });
      return;
    }

    next();
  };
};

export const verifyUser = requireRole("user");
export const verifyAdmin = requireRole("admin");

export const verifyOperator: RequestHandler = (req, res, next) => {
  const user = (req as AuthenticatedRequest).authUser;

  if (!user) {
    res.status(401).json({
      success: false,
      message: "Unauthorized."
    });
    return;
  }

  if (user.role !== "operator") {
    res.status(403).json({
      success: false,
      message: "Operator access required."
    });
    return;
  }

  if (!user.operatorVerified) {
    res.status(403).json({
      success: false,
      message: "Operator verification is pending."
    });
    return;
  }

  next();
};
