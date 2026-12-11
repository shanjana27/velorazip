import dotenv from "dotenv";
import path from "path";
import { createApp } from "./app";
import { connectDB, disconnectDB, validateMongoConfiguration } from "./config/db";
import { getJwtSecret } from "./middleware/auth";
import { synchroniseAiCatalogue } from "./services/catalogueSync";

dotenv.config({ path: path.resolve(__dirname, "../.env") });

async function start(): Promise<void> {
  validateMongoConfiguration();
  getJwtSecret();
  await connectDB();
  await synchroniseAiCatalogue();
  const app = createApp();
  const port = Number(process.env.PORT || 4000);
  const server = app.listen(port, () => console.info(`Velora backend listening on port ${port}.`));
  const catalogueSyncTimer = setInterval(() => { void synchroniseAiCatalogue(); }, 30_000);
  catalogueSyncTimer.unref();
  let shuttingDown = false;

  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(catalogueSyncTimer);
    server.close(() => {
      disconnectDB()
        .then(() => console.info("Velora backend shut down cleanly."))
        .catch(() => {
          console.error("MongoDB disconnection failed during shutdown.");
          process.exitCode = 1;
        });
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

start().catch(async (error: unknown) => {
  const message = error instanceof Error ? error.message : "";
  const safeStartupMessages = [
    "MONGODB_URI is required;",
    "MONGODB_URI must be a valid MongoDB Atlas",
    "JWT_SECRET is required",
    "Unable to connect to MongoDB Atlas",
    "Connected database name did not match velora",
    "MongoDB Atlas collection initialization failed",
  ];
  const safeMessage = safeStartupMessages.find((safe) => message.startsWith(safe));
  console.error(safeMessage ? message : "Backend startup failed. Check sanitized database configuration diagnostics.");
  await disconnectDB().catch(() => {
    console.error("MongoDB disconnect failed during startup cleanup.");
  });
  process.exitCode = 1;
});
