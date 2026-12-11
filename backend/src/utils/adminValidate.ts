import { z } from "zod";

const currency = z.number().finite().min(0).max(100_000_000);
const optionalText = (max: number) => z.string().trim().max(max).optional();

export const AdminProductCreateSchema = z.object({
  product_id: z.string().trim().toUpperCase().regex(/^KOT\d{3}$/),
  product_name: z.string().trim().min(1).max(180),
  category: z.string().trim().min(1).max(100),
  listed_sale_price_inr: currency,
  listed_regular_price_inr: currency,
  material_as_listed: z.string().trim().max(160).default("Not provided"),
  product_type: z.string().trim().max(120).default("Not provided"),
  tags: z.string().trim().max(500).default(""),
  sustainability_evidence_note: z.string().trim().max(1000).default(""),
  stock_quantity: z.string().trim().max(80).default("Not provided"),
  minimum_order_quantity: z.string().trim().max(80).default("Not provided"),
  custom_branding_available: z.string().trim().max(80).default("Not provided"),
  bulk_availability: z.string().trim().max(80).default("Not provided"),
  stock_status: z.string().trim().max(80).default("Availability not verified"),
  occasion_tags: z.string().trim().max(300).default(""),
  product_page_url: z.string().trim().max(1000).default(""),
  price_usage_note: z.string().trim().max(500).default(""),
  data_status: z.string().trim().max(80).default("pending_confirmation"),
  image_data_url: z.string().max(7_000_000).optional(),
}).strict();

export const AdminProductUpdateSchema = AdminProductCreateSchema
  .omit({ product_id: true })
  .partial()
  .extend({ active: z.boolean().optional() })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one product field to update");

export const InventoryChangeSchema = z.object({
  mode: z.enum(["set", "adjust"]),
  quantity: z.number().int().min(-1_000_000).max(1_000_000),
  reason: z.string().trim().min(3).max(500),
  low_stock_threshold: z.number().int().min(0).max(1_000_000).nullable().optional(),
}).strict().refine(
  (value) => value.mode !== "set" || value.quantity >= 0,
  { message: "Stock quantity cannot be negative", path: ["quantity"] }
);

export const SupplierSchema = z.object({
  name: z.string().trim().min(1).max(160),
  contact_person: optionalText(120),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  phone: optionalText(30),
  address: optionalText(500),
  notes: optionalText(1000),
  active: z.boolean().optional(),
}).strict();

export const SupplierPricingSchema = z.object({
  supplier_id: z.string().regex(/^[a-f\d]{24}$/i),
  product_id: z.string().trim().toUpperCase().regex(/^KOT\d{3}$/),
  purchase_price_inr: currency.nullable().optional(),
  minimum_order_quantity: z.number().int().min(1).max(1_000_000).nullable().optional(),
  bulk_tiers: z.array(z.object({
    minimum_quantity: z.number().int().min(1).max(1_000_000),
    unit_price_inr: currency,
  }).strict()).max(20).default([]),
  status: z.enum(["pending_confirmation", "confirmed"]),
  effective_from: z.string().datetime().optional(),
  effective_until: z.string().datetime().optional(),
  notes: optionalText(1000),
}).strict().refine((value) => {
  if (value.status !== "confirmed") return true;
  return value.purchase_price_inr !== null && value.purchase_price_inr !== undefined;
}, { message: "A confirmed supplier price requires a purchase price", path: ["purchase_price_inr"] });

export const CommercialPricingRuleSchema = z.object({
  status: z.enum(["pending_confirmation", "confirmed", "not_applicable"]),
  amount_inr: currency.nullable().optional(),
  rate_percent: z.number().min(0).max(100).nullable().optional(),
  effective_from: z.string().datetime().optional(),
  effective_until: z.string().datetime().optional(),
  notes: optionalText(1000),
}).strict();

const charge = z.discriminatedUnion("status", [
  z.object({ status: z.literal("confirmed"), amount_inr: currency }).strict(),
  z.object({ status: z.literal("not_applicable"), amount_inr: z.null() }).strict(),
]);

export const FinalizeQuotationSchema = z.object({
  products: z.array(z.object({
    product_id: z.string().trim().toUpperCase().regex(/^KOT\d{3}$/),
    unit_price_inr: currency,
  }).strict()).min(1).max(30),
  charges: z.object({
    packaging: charge,
    customisation: charge,
    ribbon: charge,
    gift_card: charge,
    delivery: charge,
  }).strict(),
  bulk_discount_inr: currency,
  gst: z.discriminatedUnion("treatment", [
    z.object({
      treatment: z.enum(["exclusive", "inclusive"]),
      rate_percent: z.number().min(0).max(100),
    }).strict(),
    z.object({
      treatment: z.literal("not_applicable"),
      rate_percent: z.null(),
    }).strict(),
  ]),
  terms_note: z.string().trim().max(2000).default(""),
}).strict();

export const AdminStatusSchema = z.object({
  status: z.enum([
    "placed",
    "under_review",
    "in_review",
    "awaiting_customer_info",
    "responded",
    "accepted",
    "declined",
    "closed",
    "expired",
    "processing",
    "preparing",
    "shipped",
    "out_for_delivery",
    "delivered",
    "cancelled",
  ]),
  public_response: z.string().trim().max(2000).optional(),
  customer_note: z.string().trim().max(500).optional(),
  tracking_number: z.string().trim().max(120).optional(),
  courier_name: z.string().trim().max(120).optional(),
  estimated_delivery_date: z.string().datetime().nullable().optional(),
}).strict();

export const AdminNoteSchema = z.object({
  note: z.string().trim().min(1).max(3000),
}).strict();

export const FeedbackReviewSchema = z.object({
  review_status: z.enum(["received", "reviewed"]),
  admin_response: z.string().trim().max(2000).optional(),
}).strict();

export const CreateAdminOrderSchema = z.object({
  quotation_id: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();

export const ProductImageDataUrlSchema = z.string().max(7_000_000).refine((value) => {
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > 5 * 1024 * 1024 || bytes.toString("base64") !== match[2]) return false;
  if (match[1] === "image/png") {
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    if (bytes.length < 45 || !bytes.subarray(0, 8).equals(signature)) return false;
    let offset = 8;
    let firstChunk = true;
    let hasImageData = false;
    while (offset + 12 <= bytes.length) {
      const length = bytes.readUInt32BE(offset);
      const end = offset + length + 12;
      if (end > bytes.length) return false;
      const type = bytes.subarray(offset + 4, offset + 8).toString("ascii");
      if (firstChunk) {
        if (type !== "IHDR" || length !== 13) return false;
        const width = bytes.readUInt32BE(offset + 8);
        const height = bytes.readUInt32BE(offset + 12);
        if (width === 0 || height === 0 || width > 4096 || height > 4096 || width * height > 16_000_000) return false;
        firstChunk = false;
      }
      if (type === "IDAT") hasImageData = true;
      if (type === "IEND") return length === 0 && hasImageData && end === bytes.length;
      offset = end;
    }
    return false;
  }
  if (
    bytes.length < 4 ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[bytes.length - 2] !== 0xff ||
    bytes[bytes.length - 1] !== 0xd9
  ) return false;
  const startOfFrameMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  let offset = 2;
  while (offset < bytes.length - 2 && bytes[offset] === 0xff) {
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xda || marker === 0xd9) return false;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return false;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) return false;
    if (startOfFrameMarkers.has(marker)) {
      if (length < 7) return false;
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      return width > 0 && height > 0 && width <= 4096 && height <= 4096 && width * height <= 16_000_000;
    }
    offset += length;
  }
  return false;
}, "Image must be a valid PNG, JPG, or JPEG file up to 5 MB");
