import type { Request, Response, NextFunction, RequestHandler } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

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

  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: baseURL,
      audience: baseURL
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.role !== "string"
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid token payload."
      });
      return;
    }

    (req as AuthenticatedRequest).authUser = {
      id: payload.sub,
      role: payload.role,
      operatorVerified: payload.operatorVerified === true
    };

    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token."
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

export const verifyOperator: RequestHandler = (
  req,
  res,
  next
) => {
  const user = (req as AuthenticatedRequest).authUser;

  if (!user || user.role !== "operator") {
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

export const verifyAdmin = requireRole("admin");
