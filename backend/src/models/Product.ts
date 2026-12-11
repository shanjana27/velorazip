import { Document, model, Schema, Types } from "mongoose";

export interface IProduct extends Document {
  product_id: string;
  product_name: string;
  category: string;
  listed_sale_price_inr: number;
  listed_regular_price_inr: number;
  material_as_listed: string;
  product_type: string;
  tags: string;
  sustainability_evidence_note: string;
  stock_quantity: string;
  minimum_order_quantity: string;
  custom_branding_available: string;
  bulk_availability: string;
  stock_status: string;
  occasion_tags: string;
  image_filename: string;
  image_url_path: string;
  product_page_url: string;
  price_usage_note: string;
  data_status: string;
  active: boolean;
  source: "ai_catalogue" | "verified_csv" | "admin";
  inventory: {
    available_quantity: number | null;
    low_stock_threshold: number | null;
    updated_by?: Types.ObjectId;
  };
  created_by?: Types.ObjectId;
  updated_by?: Types.ObjectId;
}

const ProductSchema = new Schema<IProduct>(
  {
    product_id: { type: String, required: true, uppercase: true, trim: true, match: /^KOT\d{3}$/ },
    product_name: { type: String, required: true, trim: true, maxlength: 180 },
    category: { type: String, required: true, trim: true, maxlength: 100 },
    listed_sale_price_inr: { type: Number, required: true, min: 0 },
    listed_regular_price_inr: { type: Number, required: true, min: 0 },
    material_as_listed: { type: String, required: true, trim: true, maxlength: 160 },
    product_type: { type: String, required: true, trim: true, maxlength: 120 },
    tags: { type: String, default: "", maxlength: 500 },
    sustainability_evidence_note: { type: String, default: "", maxlength: 1000 },
    stock_quantity: { type: String, default: "Not provided", maxlength: 80 },
    minimum_order_quantity: { type: String, default: "Not provided", maxlength: 80 },
    custom_branding_available: { type: String, default: "Not provided", maxlength: 80 },
    bulk_availability: { type: String, default: "Not provided", maxlength: 80 },
    stock_status: { type: String, default: "Availability not verified", maxlength: 80 },
    occasion_tags: { type: String, default: "", maxlength: 300 },
    image_filename: { type: String, default: "", maxlength: 180 },
    image_url_path: { type: String, default: "", maxlength: 500 },
    product_page_url: { type: String, default: "", maxlength: 1000 },
    price_usage_note: { type: String, default: "", maxlength: 500 },
    data_status: { type: String, default: "pending_confirmation", maxlength: 80 },
    active: { type: Boolean, default: true, index: true },
    source: { type: String, enum: ["ai_catalogue", "verified_csv", "admin"], default: "admin" },
    inventory: {
      available_quantity: { type: Number, min: 0, default: null },
      low_stock_threshold: { type: Number, min: 0, default: null },
      updated_by: { type: Schema.Types.ObjectId, ref: "User" },
    },
    created_by: { type: Schema.Types.ObjectId, ref: "User" },
    updated_by: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { collection: "products", timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

ProductSchema.index({ product_id: 1 }, { unique: true });
ProductSchema.index({ category: 1, active: 1 });
ProductSchema.index({ product_name: "text", product_id: "text" });

export const Product = model<IProduct>("Product", ProductSchema);
