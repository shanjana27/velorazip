import { z } from "zod";

function validPng(bytes: Buffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (bytes.length < 45 || !bytes.subarray(0, 8).equals(signature)) return false;

  let offset = 8;
  let firstChunk = true;
  let hasImageData = false;
  while (offset + 12 <= bytes.length) {
    const chunkLength = bytes.readUInt32BE(offset);
    const chunkEnd = offset + 12 + chunkLength;
    if (chunkEnd > bytes.length) return false;
    const chunkType = bytes.subarray(offset + 4, offset + 8).toString("ascii");
    if (firstChunk) {
      if (chunkType !== "IHDR" || chunkLength !== 13) return false;
      const width = bytes.readUInt32BE(offset + 8);
      const height = bytes.readUInt32BE(offset + 12);
      if (width === 0 || height === 0 || width > 4096 || height > 4096 || width * height > 16_000_000) {
        return false;
      }
      firstChunk = false;
    }
    if (chunkType === "IDAT") hasImageData = true;
    if (chunkType === "IEND") {
      return chunkLength === 0 && hasImageData && chunkEnd === bytes.length;
    }
    offset = chunkEnd;
  }
  return false;
}

function validJpeg(bytes: Buffer) {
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
    const segmentLength = bytes.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return false;
    if (startOfFrameMarkers.has(marker)) {
      if (segmentLength < 7) return false;
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      return width > 0 && height > 0 && width <= 4096 && height <= 4096 && width * height <= 16_000_000;
    }
    offset += segmentLength;
  }
  return false;
}

export const RecommendSchema = z.object({
  occasion: z.string().min(1),
  recipient_type: z.string().min(1),
  recipient_count: z.number().int().min(1),
  budget_per_person_inr: z.number().min(1),
  sustainability_priority: z.number().int().min(1).max(5),
  preferred_categories: z.array(z.string()).default([]),
  preferred_materials: z.array(z.string()).default([]),
});

const SaveHamperFieldsSchema = z.object({
  name: z.string().trim().min(1).max(80).default("Untitled hamper"),
  occasion: z.string().min(1),
  recipient_type: z.string().min(1),
  recipient_count: z.number().int().min(1),
  budget_per_person_inr: z.number().min(1),
  sustainability_priority: z.number().int().min(1).max(5),
  packaging_cost_inr: z.number().nonnegative().optional(),
  customisation_cost_inr: z.number().nonnegative().optional(),
  gst_percent: z.number().min(0).max(100).optional(),
  preferred_categories: z.array(z.string()).default([]),
  preferred_materials: z.array(z.string()).default([]),
  selected_products: z.array(z.string().regex(/^KOT\d{3}$/)).max(30).default([])
    .refine((products) => new Set(products).size === products.length, "Products must be unique"),
  product_quantities: z.array(z.object({
    product_id: z.string().regex(/^KOT\d{3}$/),
    quantity_per_hamper: z.number().int().min(1),
  })).max(30).default([])
    .refine(
      (quantities) => new Set(quantities.map((item) => item.product_id)).size === quantities.length,
      "Product quantities must be unique"
    ),
  product_positions: z.array(z.object({
    product_id: z.string().regex(/^KOT\d{3}$/),
    pos_x: z.number().min(0).max(1),
    pos_y: z.number().min(0).max(1),
    layer: z.number().int().min(0).max(20),
    manual_position: z.boolean().optional(),
  })).max(30).default([])
    .refine(
      (positions) => new Set(positions.map((item) => item.product_id)).size === positions.length,
      "Product positions must be unique"
    ),
  personalisation: z.object({
    company_name: z.string().trim().max(120).default(""),
    company_logo_data_url: z.string().max(700_000).nullable().default(null)
      .refine((value) => {
        if (value === null) return true;
        const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
        if (!match) return false;
        const bytes = Buffer.from(match[2], "base64");
        if (bytes.length > 512 * 1024 || bytes.toString("base64") !== match[2]) return false;
        return match[1] === "image/png" ? validPng(bytes) : validJpeg(bytes);
      }, "Logo must be a PNG, JPG, or JPEG image up to 512 KB"),
    ribbon_enabled: z.boolean().default(false),
    ribbon_colour: z.enum(["champagne", "burgundy", "blush", "ivory"]).default("champagne"),
    ribbon_style: z.enum(["classic", "double", "minimal"]).default("classic"),
    gift_card_template: z.enum(["ivory", "champagne", "burgundy"]).default("ivory"),
    gift_card_message: z.string().max(500).default(""),
    gift_card_font: z.enum(["serif", "sans", "script"]).default("serif"),
    gift_card_alignment: z.enum(["left", "center", "right"]).default("center"),
  }).optional(),
  packaging: z.string().max(120).optional(),
  ribbon_colour: z.string().max(80).optional(),
  gift_card_message: z.string().max(500).optional(),
  status: z.enum(["draft", "confirmed", "quoted"]).default("draft"),
});

export const SaveHamperSchema = SaveHamperFieldsSchema.superRefine((data, context) => {
  for (const [index, item] of data.product_quantities.entries()) {
    if (!data.selected_products.includes(item.product_id)) {
      context.addIssue({
        code: "custom",
        path: ["product_quantities", index, "product_id"],
        message: "Product quantity must reference a selected product",
      });
    }
  }
  for (const [index, item] of data.product_positions.entries()) {
    if (!data.selected_products.includes(item.product_id)) {
      context.addIssue({
        code: "custom",
        path: ["product_positions", index, "product_id"],
        message: "Product position must reference a selected product",
      });
    }
  }
});

export const UpdateHamperSchema = SaveHamperFieldsSchema.partial().superRefine((data, context) => {
  if (!data.selected_products) return;
  for (const [index, item] of (data.product_quantities ?? []).entries()) {
    if (!data.selected_products.includes(item.product_id)) {
      context.addIssue({
        code: "custom",
        path: ["product_quantities", index, "product_id"],
        message: "Product quantity must reference a selected product",
      });
    }
  }
  for (const [index, item] of (data.product_positions ?? []).entries()) {
    if (!data.selected_products.includes(item.product_id)) {
      context.addIssue({
        code: "custom",
        path: ["product_positions", index, "product_id"],
        message: "Product position must reference a selected product",
      });
    }
  }
});

export const OptimiseHamperSchema = z.object({
  recommendations: z.array(z.record(z.string(), z.unknown())).min(1),
  budget_per_person_inr: z.number().positive(),
  recipient_count: z.number().int().min(1),
  min_items: z.number().int().min(1).max(10).default(1),
  max_items: z.number().int().min(1).max(10).default(5),
  packaging_cost_inr: z.number().nonnegative().default(0),
  customisation_cost_inr: z.number().nonnegative().default(0),
  gst_percent: z.number().min(0).max(100).default(0),
  preferred_categories: z.array(z.string()).default([]),
  preferred_materials: z.array(z.string()).default([]),
  allow_over_budget: z.boolean().default(false),
});

const CompanyQuotationDetailsSchema = z.object({
  legal_name: z.string().trim().min(2).max(160),
  contact_person: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(30)
    .regex(/^[+]?[\d\s().-]+$/)
    .refine((value) => value.replace(/\D/g, "").length >= 7 && value.replace(/\D/g, "").length <= 15),
  billing_address: z.string().trim().min(5).max(500),
  delivery_address: z.string().trim().min(5).max(500),
  gstin: z.string().trim().max(15).optional()
    .transform((value) => value?.toUpperCase() || undefined)
    .refine((value) => value === undefined || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)),
  occasion: z.string().trim().min(1).max(160),
  required_delivery_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value &&
        value >= new Date().toISOString().slice(0, 10);
    }, "Delivery date must be today or later"),
  recipient_count: z.number().int().min(1),
});

export const QuotationSchema = z.object({
  hamper_id: z.string().min(1),
  company_details: CompanyQuotationDetailsSchema,
});

export const CreateEnquirySchema = z.object({
  quotation_id: z.string().min(1),
});

export const RegisterSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72)
    .refine((password) => Buffer.byteLength(password, "utf8") <= 72, "Password exceeds bcrypt's 72-byte limit"),
});

export const LoginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export const ProfileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  company_name: z.string().trim().max(160),
  phone: z.string().trim().max(30).refine(
    (value) => {
      if (value === "") return true;
      const digits = value.replace(/\D/g, "").length;
      return /^[+]?[\d\s().-]+$/.test(value) && digits >= 7 && digits <= 15;
    },
    "Enter a valid phone number"
  ),
  company_address: z.string().trim().max(500),
  delivery_address: z.string().trim().max(500),
}).strict().partial().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one profile field to update"
);

export const CreateOrderSchema = z.object({
  hamper_id: z.string().min(1),
  quotation_id: z.string().optional(),
});

const LegacyFeedbackSchema = z.object({
  hamper_id: z.string().optional(),
  occasion: z.string().min(1),
  budget_per_person: z.number().min(1),
  recipient_count: z.number().int().min(1),
  selected_products: z.array(z.string().regex(/^KOT\d{3}$/)).max(30).default([])
    .refine((products) => new Set(products).size === products.length, "Products must be unique"),
  packaging: z.string().optional(),
  ribbon: z.string().optional(),
  gift_card: z.boolean().default(false),
  overall_rating: z.number().int().min(1).max(5),
  product_satisfaction: z.number().int().min(1).max(5),
  design_satisfaction: z.number().int().min(1).max(5),
  feedback_comments: z.string().optional(),
});

const CustomerFeedbackSchema = z.object({
  hamper_id: z.string().optional(),
  category: z.enum(["product_quality", "hamper_design", "delivery", "overall_experience"]),
  rating: z.number().int().min(1).max(5),
  comments: z.string().trim().max(2000).optional(),
}).strict();

export const FeedbackSchema = z.union([CustomerFeedbackSchema, LegacyFeedbackSchema]);
