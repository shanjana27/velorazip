import { Document, model, Schema, Types } from "mongoose";

export type CommercialPricingKey =
  | "packaging"
  | "customisation"
  | "ribbon"
  | "gift_card"
  | "delivery"
  | "gst";

export interface ICommercialPricingRule extends Document {
  key: CommercialPricingKey;
  status: "pending_confirmation" | "confirmed" | "not_applicable";
  amount_inr?: number | null;
  rate_percent?: number | null;
  effective_from?: Date;
  effective_until?: Date;
  notes?: string;
  updated_by?: Types.ObjectId;
}

const CommercialPricingRuleSchema = new Schema<ICommercialPricingRule>(
  {
    key: {
      type: String,
      required: true,
      enum: ["packaging", "customisation", "ribbon", "gift_card", "delivery", "gst"],
    },
    status: {
      type: String,
      required: true,
      enum: ["pending_confirmation", "confirmed", "not_applicable"],
      default: "pending_confirmation",
    },
    amount_inr: { type: Number, min: 0, default: null },
    rate_percent: { type: Number, min: 0, max: 100, default: null },
    effective_from: Date,
    effective_until: Date,
    notes: { type: String, trim: true, maxlength: 1000 },
    updated_by: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { collection: "commercial_pricing_rules", timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

CommercialPricingRuleSchema.index({ key: 1 }, { unique: true });

export const CommercialPricingRule = model<ICommercialPricingRule>(
  "CommercialPricingRule",
  CommercialPricingRuleSchema
);
