import mongoose from "mongoose";
import { User } from "../models/User";
import { Hamper } from "../models/Hamper";
import { Quotation } from "../models/Quotation";
import { Feedback } from "../models/Feedback";
import { Order } from "../models/Order";
import { Enquiry } from "../models/Enquiry";
import { Product } from "../models/Product";
import { Supplier } from "../models/Supplier";
import { SupplierPricing } from "../models/SupplierPricing";
import { CommercialPricingRule } from "../models/CommercialPricingRule";
import { InventoryAdjustment } from "../models/InventoryAdjustment";
import { AdminNote } from "../models/AdminNote";
import { AuditEvent } from "../models/AuditEvent";

const MAX_CONNECT_ATTEMPTS = 3;
const COLLECTION_MODELS = [
  User, Hamper, Quotation, Feedback, Order, Enquiry, Product, Supplier,
  SupplierPricing, CommercialPricingRule, InventoryAdjustment, AdminNote, AuditEvent,
];
let listenersRegistered = false;

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("MONGODB_URI is required; configure a MongoDB Atlas connection.");
  }

  try {
    const parsed = new URL(uri);
    const hostname = parsed.hostname.toLowerCase();
    const isLoopback =
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "0.0.0.0" ||
      hostname === "::1";
    if (
      !uri.startsWith("mongodb+srv://") ||
      !hostname.endsWith(".mongodb.net") ||
      isLoopback
    ) {
      throw new Error("unsupported host or scheme");
    }
  } catch {
    throw new Error("MONGODB_URI must be a valid MongoDB Atlas mongodb+srv:// URI.");
  }

  return uri;
}

export function validateMongoConfiguration(): void {
  getMongoUri();
}

function getErrorCategory(error: unknown): string {
  const err = error && typeof error === "object"
    ? error as { name?: string; code?: string | number; message?: string }
    : {};
  const message = (err.message ?? "").toLowerCase();
  if (err.code === 18 || /authentication|auth failed/.test(message)) return "authentication";
  if (/enotfound|eai_again|getaddrinfo|dns/.test(message)) return "DNS";
  if (/timeout|timed out|server selection/.test(message)) return "timeout";
  if (/econn|network|socket/.test(message)) return "network";
  return err.name ?? "connection";
}

function registerConnectionListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;
  mongoose.connection.on("connected", () => console.info("MongoDB Atlas connection established."));
  mongoose.connection.on("disconnected", () => console.warn("MongoDB Atlas connection disconnected."));
  mongoose.connection.on("error", (error: unknown) => {
    console.error(`MongoDB connection error (${getErrorCategory(error)}).`);
  });
}

export async function connectDB(): Promise<void> {
  const uri = getMongoUri();
  registerConnectionListeners();

  let lastError: unknown;
  let attemptsMade = 0;
  for (let attempt = 1; attempt <= MAX_CONNECT_ATTEMPTS; attempt += 1) {
    attemptsMade = attempt;
    try {
      await mongoose.connect(uri, {
        dbName: "velora",
        maxPoolSize: 10,
        minPoolSize: 0,
        maxIdleTimeMS: 30_000,
        serverSelectionTimeoutMS: 10_000,
        connectTimeoutMS: 10_000,
      });
      lastError = undefined;
      break;
    } catch (error) {
      lastError = error;
      console.error(
        `MongoDB Atlas connection attempt ${attempt}/${MAX_CONNECT_ATTEMPTS} failed (${getErrorCategory(error)}).`
      );
      if (attempt < MAX_CONNECT_ATTEMPTS && getErrorCategory(error) !== "authentication") {
        await new Promise((resolve) => setTimeout(resolve, 1_000 * 2 ** (attempt - 1)));
      } else {
        break;
      }
    }
  }

  if (lastError !== undefined) {
    await mongoose.disconnect().catch(() => {
      console.error("MongoDB disconnect failed after connection retries.");
    });
    throw new Error(
      `Unable to connect to MongoDB Atlas after ${attemptsMade} attempts (${getErrorCategory(lastError)}). Check Atlas DNS, network access, credentials, and timeout settings.`
    );
  }

  if (mongoose.connection.name !== "velora" || !mongoose.connection.db) {
    await mongoose.disconnect().catch(() => {
      console.error("MongoDB disconnect failed after database-name validation.");
    });
    throw new Error("Connected database name did not match velora.");
  }
  try {
    await Promise.all(COLLECTION_MODELS.map(async (model) => {
      try {
        const collectionExists = await mongoose.connection.db
          ?.listCollections({ name: model.collection.collectionName }, { nameOnly: true })
          .hasNext();
        if (!collectionExists) await model.createCollection();
        await model.createIndexes();
      } catch (error) {
        const details = error && typeof error === "object"
          ? error as { code?: string | number }
          : {};
        console.error(
          `MongoDB initialization failed for collection ${model.collection.collectionName} ` +
          `(${getErrorCategory(error)}, code ${details.code ?? "unknown"}).`
        );
        throw error;
      }
    }));
  } catch (error) {
    await mongoose.disconnect().catch(() => {
      console.error("MongoDB disconnect failed after collection initialization error.");
    });
    throw new Error(
      `MongoDB Atlas collection initialization failed (${getErrorCategory(error)}). Check database-user permissions.`
    );
  }
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}

export function getDatabaseStatus(): {
  status: "connected" | "connecting" | "disconnected" | "disconnecting";
  name: string | null;
} {
  const states: Record<number, "disconnected" | "connected" | "connecting" | "disconnecting"> = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  return {
    status: states[mongoose.connection.readyState] ?? "disconnected",
    name: mongoose.connection.readyState === 1 ? mongoose.connection.name : null,
  };
}
