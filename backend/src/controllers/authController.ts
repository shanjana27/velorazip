import { NextFunction, Request, Response } from "express";
import jwt, { SignOptions } from "jsonwebtoken";
import { User } from "../models/User";
import { LoginSchema, ProfileUpdateSchema, RegisterSchema } from "../utils/validate";
import { getJwtSecret } from "../middleware/auth";

function createToken(user: { id: string; role: "customer" | "admin" }): string {
  const options: SignOptions = {
    expiresIn: (process.env.JWT_EXPIRES_IN || "1d") as SignOptions["expiresIn"],
  };
  return jwt.sign({ role: user.role }, getJwtSecret(), { ...options, subject: user.id });
}

function serializeUser(user: InstanceType<typeof User>) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    company_name: user.company_name ?? "",
    phone: user.phone ?? "",
    company_address: user.company_address ?? "",
    delivery_address: user.delivery_address ?? "",
  };
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const data = RegisterSchema.parse(req.body);
    const user = await User.create(data);
    res.status(201).json({
      token: createToken({ id: user.id, role: user.role }),
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const data = LoginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email.toLowerCase() }).select("+password");
    if (!user || !(await user.comparePassword(data.password))) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    res.json({
      token: createToken({ id: user.id, role: user.role }),
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function currentUser(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await User.findById(req.user?.id);
    if (!user) {
      res.status(401).json({ error: "User account no longer exists" });
      return;
    }
    res.json(serializeUser(user));
  } catch (error) {
    next(error);
  }
}

export async function updateCurrentUser(req: Request, res: Response, next: NextFunction) {
  try {
    const data = ProfileUpdateSchema.parse(req.body);
    const user = await User.findByIdAndUpdate(
      req.user?.id,
      { $set: data },
      { returnDocument: "after", runValidators: true }
    );
    if (!user) {
      res.status(404).json({ error: "User account no longer exists" });
      return;
    }
    res.json(serializeUser(user));
  } catch (error) {
    next(error);
  }
}
