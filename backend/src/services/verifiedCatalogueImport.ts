import { Product } from "../models/Product";

export async function importVerifiedCatalogueRecords(records: Record<string, string>[]) {
  const summary = { imported: 0, skipped: 0, failed: [] as Array<{ product_id: string; reason: string }> };
  for (const record of records) {
    const productId = record.product_id.toUpperCase();
    const fields: Record<string, unknown> = {
      product_id: productId,
      product_name: record.product_name,
      category: record.category,
      listed_sale_price_inr: Number(record.listed_sale_price_inr),
      listed_regular_price_inr: Number(record.listed_regular_price_inr),
      material_as_listed: record.material_as_listed,
      product_type: record.product_type,
      tags: record.tags,
      sustainability_evidence_note: record.sustainability_evidence_note,
      stock_quantity: record.stock_quantity,
      minimum_order_quantity: record.minimum_order_quantity,
      custom_branding_available: record.custom_branding_available,
      bulk_availability: record.bulk_availability,
      stock_status: record.stock_status,
      occasion_tags: record.occasion_tags,
      image_filename: `${productId}.jpg`,
      image_url_path: `images/${productId}.jpg`,
      product_page_url: record.product_page_url,
      price_usage_note: record.price_usage_note,
      data_status: record.data_status,
      source: "verified_csv",
      active: true,
      inventory: { available_quantity: null, low_stock_threshold: null },
    };
    try {
      const result = await Product.updateOne(
        { product_id: productId },
        { $setOnInsert: fields },
        { upsert: true },
      );
      if (result.upsertedCount) summary.imported += 1;
      else summary.skipped += 1;
    } catch (error) {
      summary.failed.push({ product_id: productId, reason: error instanceof Error ? error.name : "DatabaseError" });
    }
  }
  return summary;
}
