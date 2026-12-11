import { Schema, model, Document, Types } from "mongoose";

export interface IHamper extends Document {
  user_id: Types.ObjectId;
  name: string;
  occasion: string;
  recipient_type: string;
  recipient_count: number;
  budget_per_person_inr: number;
  sustainability_priority: number;
  packaging_cost_inr?: number;
  customisation_cost_inr?: number;
  gst_percent?: number;
  preferred_categories: string[];
  preferred_materials: string[];
  selected_products: string[];
  product_quantities?: Array<{ product_id: string; quantity_per_hamper: number }>;
  product_positions?: Array<{
    product_id: string;
    pos_x: number;
    pos_y: number;
    layer: number;
    manual_position?: boolean;
  }>;
  personalisation?: {
    company_name: string;
    company_logo_data_url: string | null;
    ribbon_enabled: boolean;
    ribbon_colour: "champagne" | "burgundy" | "blush" | "ivory";
    ribbon_style: "classic" | "double" | "minimal";
    gift_card_template: "ivory" | "champagne" | "burgundy";
    gift_card_message: string;
    gift_card_font: "serif" | "sans" | "script";
    gift_card_alignment: "left" | "center" | "right";
  };
  pricing_basis?: "catalogue_listed_prices_only" | "configured_charges";
  packaging?: string;
  ribbon_colour?: string;
  gift_card_message?: string;
  total_price_per_hamper_inr?: number;
  status: "draft" | "confirmed" | "quoted";
  created_at: Date;
  updated_at: Date;
}

const HamperSchema = new Schema<IHamper>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, default: "Untitled hamper", maxlength: 80 },
    occasion: { type: String, required: true },
    recipient_type: { type: String, required: true },
    recipient_count: { type: Number, required: true, min: 1 },
    budget_per_person_inr: { type: Number, required: true, min: 1 },
    sustainability_priority: { type: Number, required: true, min: 1, max: 5 },
    packaging_cost_inr: { type: Number, min: 0 },
    customisation_cost_inr: { type: Number, min: 0 },
    gst_percent: { type: Number, min: 0, max: 100 },
    preferred_categories: [String],
    preferred_materials: [String],
    selected_products: [String],
    product_quantities: [{
      _id: false,
      product_id: { type: String, required: true },
      quantity_per_hamper: { type: Number, required: true, min: 1 },
    }],
    product_positions: [{
      _id: false,
      product_id: { type: String, required: true },
      pos_x: { type: Number, required: true, min: 0, max: 1 },
      pos_y: { type: Number, required: true, min: 0, max: 1 },
      layer: { type: Number, required: true, min: 0, max: 20 },
      manual_position: Boolean,
    }],
    personalisation: {
      company_name: { type: String, default: "", maxlength: 120 },
      company_logo_data_url: { type: String, default: null, select: false },
      ribbon_enabled: { type: Boolean, default: false },
      ribbon_colour: { type: String, enum: ["champagne", "burgundy", "blush", "ivory"], default: "champagne" },
      ribbon_style: { type: String, enum: ["classic", "double", "minimal"], default: "classic" },
      gift_card_template: { type: String, enum: ["ivory", "champagne", "burgundy"], default: "ivory" },
      gift_card_message: { type: String, maxlength: 500, default: "" },
      gift_card_font: { type: String, enum: ["serif", "sans", "script"], default: "serif" },
      gift_card_alignment: { type: String, enum: ["left", "center", "right"], default: "center" },
    },
    pricing_basis: {
      type: String,
      enum: ["catalogue_listed_prices_only", "configured_charges"],
    },
    packaging: { type: String, maxlength: 120 },
    ribbon_colour: { type: String, maxlength: 80 },
    gift_card_message: { type: String, maxlength: 500 },
    total_price_per_hamper_inr: Number,
    status: { type: String, enum: ["draft", "confirmed", "quoted"], default: "draft" },
  },
  {
    collection: "hampers",
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

HamperSchema.index({ user_id: 1, status: 1, updated_at: -1 });

export const Hamper = model<IHamper>("Hamper", HamperSchema);
