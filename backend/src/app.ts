import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { getDatabaseStatus } from "./config/db";
import { errorHandler } from "./middleware/errorHandler";
import authRoutes from "./routes/authRoutes";
import catalogueRoutes from "./routes/catalogueRoutes";
import enquiryRoutes from "./routes/enquiryRoutes";
import feedbackRoutes from "./routes/feedbackRoutes";
import hamperRoutes from "./routes/hamperRoutes";
import orderRoutes from "./routes/orderRoutes";
import quotationRoutes from "./routes/quotationRoutes";
import adminRoutes from "./routes/adminRoutes";
import { getCatalogueSyncStatus } from "./services/catalogueSync";

export function createApp() {
  const app = express();
  const allowedOrigin = process.env.FRONTEND_URL || "http://localhost:5173";

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: allowedOrigin }));
  app.use(express.json({ limit: "7mb" }));
  app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));

  app.get("/health", (_req, res) => {
    const database = getDatabaseStatus();
    const catalogueSync = getCatalogueSyncStatus();
    const healthy = database.status === "connected" && database.name === "velora" && catalogueSync.status === "synchronised";
    res.status(healthy ? 200 : 503).json({
      status: healthy ? "ok" : "unavailable",
      service: "velora-backend",
      database,
      catalogue: catalogueSync,
    });
  });

  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/hampers", hamperRoutes);
  app.use("/api/v1/catalogue", catalogueRoutes);
  app.use("/api/v1/quotations", quotationRoutes);
  app.use("/api/v1/enquiries", enquiryRoutes);
  app.use("/api/v1/feedback", feedbackRoutes);
  app.use("/api/v1/orders", orderRoutes);
  app.use("/api/v1/admin", adminRoutes);
  app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
  app.use(errorHandler);

  return app;
}
