import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { readVerifiedCatalogue } from "../controllers/adminProductController";
import { Product } from "../models/Product";
import { getCatalogueProducts } from "../services/catalogue";
import { describeSyncError, getCatalogueSyncStatus, synchroniseAiCatalogue } from "../services/catalogueSync";
import { importVerifiedCatalogueRecords } from "../services/verifiedCatalogueImport";

function firstVerifiedCsvRecord(): Record<string, string> {
  const file = path.resolve(__dirname, "../../../Velora_Project_Assets/Velora_Project_Assets/catalogue/Velora_Final_Product_Catalogue.csv");
  const [header, row] = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const keys = header.split(",");
  const values = row.split(",");
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}

test("trusted CSV validates all stable IDs and existing image paths before import", () => {
  const records = readVerifiedCatalogue();
  assert.equal(records.length, 30);
  assert.equal(records[0].product_id, "KOT001");
  assert.equal(records[29].product_id, "KOT030");
  assert.equal(records[0].stock_quantity, "Needs verification");
  assert.equal(records[0].minimum_order_quantity, "Needs verification");
});

test("empty MongoDB catalogue fails clearly without an AI/CSV fallback", async () => {
  const original = Product.exists;
  Object.defineProperty(Product, "exists", { configurable: true, value: async () => null });
  try {
    await assert.rejects(getCatalogueProducts(), (error: unknown) =>
      (error as { code?: string }).code === "CATALOGUE_UNAVAILABLE"
    );
  } finally {
    Object.defineProperty(Product, "exists", { configurable: true, value: original });
  }
});

test("repeated verified CSV import is insert-only and preserves admin edits", async () => {
  const original = Product.updateOne;
  const stored = new Map<string, Record<string, unknown>>();
  const fakeUpdate = async (
    filter: { product_id: string },
    update: { $setOnInsert: Record<string, unknown> },
  ) => {
    if (stored.has(filter.product_id)) return { upsertedCount: 0 };
    stored.set(filter.product_id, { ...update.$setOnInsert });
    return { upsertedCount: 1 };
  };
  Object.defineProperty(Product, "updateOne", { configurable: true, value: fakeUpdate });
  try {
    const record = firstVerifiedCsvRecord();
    const first = await importVerifiedCatalogueRecords([record]);
    assert.equal(first.imported, 1);
    assert.equal(first.skipped, 0);
    assert.equal(stored.size, 1);

    const imported = stored.get("KOT001")!;
    imported.product_name = "Admin edited product name";
    imported.listed_sale_price_inr = 999;

    const second = await importVerifiedCatalogueRecords([record]);
    assert.equal(second.imported, 0);
    assert.equal(second.skipped, 1);
    assert.equal(stored.size, 1);
    assert.equal(stored.get("KOT001")?.product_name, "Admin edited product name");
    assert.equal(stored.get("KOT001")?.listed_sale_price_inr, 999);
  } finally {
    Object.defineProperty(Product, "updateOne", { configurable: true, value: original });
  }
});

test("backend startup refreshes the AI snapshot from MongoDB, including post-restart changes", async () => {
  const originalFind = Product.find;
  let mongoPrice = 350;
  const snapshots: Array<Record<string, unknown>[]> = [];
  Object.defineProperty(Product, "find", {
    configurable: true,
    value: () => ({ sort: () => ({ lean: async () => [{
      product_id: "KOT001", product_name: "Verified product", category: "Home",
      listed_sale_price_inr: mongoPrice, listed_regular_price_inr: 400,
      material_as_listed: "Coconut shell", product_type: "Holder",
      price_usage_note: "Listed retail price; confirm corporate pricing.",
      data_status: "public_listing_snapshot", active: true,
    }] }) }),
  });
  try {
    const push = async (products: Record<string, unknown>[]) => { snapshots.push(products); };
    assert.equal(await synchroniseAiCatalogue(push), true);
    assert.equal(snapshots[0][0].listed_sale_price_inr, 350);
    mongoPrice = 275;
    assert.equal(await synchroniseAiCatalogue(push), true);
    assert.equal(snapshots[1][0].listed_sale_price_inr, 275);
  } finally {
    Object.defineProperty(Product, "find", { configurable: true, value: originalFind });
  }
});

test("sync error diagnostics report safe cause without leaking secrets", async () => {
  const originalFind = Product.find;
  Object.defineProperty(Product, "find", {
    configurable: true,
    value: () => ({ sort: () => ({ lean: async () => [] }) }),
  });
  try {
    const ok = await synchroniseAiCatalogue(async () => undefined);
    assert.equal(ok, false);
    const status = getCatalogueSyncStatus();
    assert.equal(status.status, "failed");
    assert.match(status.error ?? "", /No active MongoDB products are available/);
  } finally {
    Object.defineProperty(Product, "find", { configurable: true, value: originalFind });
  }

  assert.equal(
    describeSyncError(new Error("AI catalogue synchronisation is not configured (missing AI_CATALOGUE_SYNC_TOKEN).")),
    "AI catalogue synchronisation is not configured (missing AI_CATALOGUE_SYNC_TOKEN).",
  );
  const axiosLikeError = {
    isAxiosError: true,
    name: "AxiosError",
    code: "ECONNREFUSED",
    config: { headers: { Authorization: "Bearer super-secret-token" } },
  };
  const summary = describeSyncError(axiosLikeError);
  assert.equal(summary, "network:ECONNREFUSED");
  assert.equal(summary.includes("super-secret-token"), false);
});
