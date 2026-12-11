import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { User } from "../models/User";

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user?.id;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const user = await User.findById(userId).select("role");
    if (!user || user.role !== "admin") {
      res.status(403).json({ error: "Administrator access required" });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}
