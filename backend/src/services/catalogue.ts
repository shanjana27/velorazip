import { Product } from "../models/Product";

const publicProductFields = [
  "product_id",
  "product_name",
  "category",
  "listed_sale_price_inr",
  "listed_regular_price_inr",
  "material_as_listed",
  "product_type",
  "tags",
  "sustainability_evidence_note",
  "stock_quantity",
  "minimum_order_quantity",
  "custom_branding_available",
  "bulk_availability",
  "stock_status",
  "occasion_tags",
  "image_filename",
  "image_url_path",
  "product_page_url",
  "price_usage_note",
  "data_status",
] as const;

type ProductFields = (typeof publicProductFields)[number];

function publicProduct(product: Partial<Record<ProductFields, unknown>>): Record<string, unknown> {
  return Object.fromEntries(
    publicProductFields
      .filter((field) => product[field] !== undefined)
      .map((field) => [field, product[field]])
  );
}

export async function getCatalogueProducts(includeInactive = false): Promise<Record<string, unknown>[]> {
  const hasMongoCatalogue = await Product.exists({});
  if (!hasMongoCatalogue) {
    const error = new Error("Product catalogue is unavailable. An administrator must import the verified catalogue.");
    Object.assign(error, { status: 503, code: "CATALOGUE_UNAVAILABLE" });
    throw error;
  }
  const filter = includeInactive ? {} : { active: true };
  const products = await Product.find(filter).sort({ product_id: 1 }).lean();
  return products.map((product) => publicProduct(product));
}

export async function getCatalogueProduct(productId: string): Promise<Record<string, unknown> | undefined> {
  const products = await getCatalogueProducts();
  return products.find(
    (product) => String(product.product_id ?? "").toUpperCase() === productId.toUpperCase()
  );
}
