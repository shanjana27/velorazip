import assert from "node:assert/strict";
import dotenv from "dotenv";
import path from "path";
import { connectDB, disconnectDB } from "../config/db";
import { getCatalogueProducts } from "../services/catalogue";
import { getHamperPrice } from "../services/pricingService";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

async function run(): Promise<void> {
  await connectDB();
  try {
    const products = await getCatalogueProducts();
    const product = products.find((item) =>
      Number.isFinite(Number(item.listed_sale_price_inr)) && Number(item.listed_sale_price_inr) >= 0
    );
    assert.ok(product, "The live catalogue must contain a product with a verified listed price.");

    const productId = String(product.product_id);
    const listedPrice = Number(product.listed_sale_price_inr);
    const singleQuantityPrice = await getHamperPrice([productId]);
    const multipliedQuantityPrice = await getHamperPrice(
      [productId],
      undefined,
      undefined,
      undefined,
      [{ product_id: productId, quantity_per_hamper: 3 }]
    );

    assert.equal(singleQuantityPrice, listedPrice);
    assert.equal(multipliedQuantityPrice, listedPrice * 3);
    console.info("Pricing checks passed: MongoDB catalogue pricing and per-hamper quantities.");
  } finally {
    await disconnectDB();
  }
}

run().catch((error: unknown) => {
  const reason = error instanceof Error ? error.message : "unknown error";
  console.error(`Pricing checks failed: ${reason}`);
  process.exitCode = 1;
});
