import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: "customer" | "admin" };
    }
  }
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET is required and must be at least 32 characters.");
  }
  return secret;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authorization = req.header("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const payload = jwt.verify(authorization.slice(7), getJwtSecret());
    if (
      typeof payload === "string" ||
      typeof payload.sub !== "string" ||
      !Types.ObjectId.isValid(payload.sub) ||
      (payload.role !== "customer" && payload.role !== "admin")
    ) {
      res.status(401).json({ error: "Invalid or expired token" });
      return;
    }
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}
