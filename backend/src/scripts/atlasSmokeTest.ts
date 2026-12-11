import { randomUUID } from "crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "path";
import { connectDB, disconnectDB, getDatabaseStatus } from "../config/db";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const testCollectionName = "velora_atlas_connection_checks";
const testId = randomUUID();

async function run(): Promise<void> {
  let inserted = false;
  try {
    await connectDB();
    if (mongoose.connection.name !== "velora" || !mongoose.connection.db) {
      throw new Error("Atlas smoke test did not connect to the velora database.");
    }

    const collection = mongoose.connection.db.collection(testCollectionName);
    await collection.insertOne({ testId, status: "created", createdAt: new Date() });
    inserted = true;

    const created = await collection.findOne({ testId });
    if (!created || created.status !== "created") throw new Error("Test document read failed.");

    const update = await collection.updateOne({ testId }, { $set: { status: "updated" } });
    if (update.modifiedCount !== 1) throw new Error("Test document update failed.");
    const updated = await collection.findOne({ testId });
    if (!updated || updated.status !== "updated") throw new Error("Updated document read failed.");

    const deletion = await collection.deleteOne({ testId });
    inserted = false;
    if (deletion.deletedCount !== 1) throw new Error("Test document deletion failed.");
    if (await collection.findOne({ testId })) throw new Error("Deleted document still exists.");

    await disconnectDB();
    if (getDatabaseStatus().status !== "disconnected") throw new Error("Database disconnect check failed.");
    await connectDB();
    if (getDatabaseStatus().status !== "connected" || mongoose.connection.name !== "velora") {
      throw new Error("Database reconnection check failed.");
    }

    console.info("Atlas CRUD smoke test passed.");
    console.info("Database: velora.");
    console.info(`Test collection: ${testCollectionName}.`);
    console.info("Connection disconnect and reconnect checks passed.");
  } finally {
    if (inserted && mongoose.connection.readyState === 1 && mongoose.connection.db) {
      await mongoose.connection.db.collection(testCollectionName).deleteOne({ testId });
    }
    await disconnectDB();
  }
}

run().catch((error: unknown) => {
  const reason = error instanceof Error ? error.name : "unknown error";
  console.error(`Atlas smoke test failed (${reason}); verify Atlas configuration and access.`);
  process.exitCode = 1;
});
