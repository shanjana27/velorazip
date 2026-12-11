import { Document, model, Schema, Types } from "mongoose";

export type SupplierPricingStatus = "pending_confirmation" | "confirmed";

export interface ISupplierPricing extends Document {
  supplier_id: Types.ObjectId;
  product_id: string;
  purchase_price_inr: number | null;
  minimum_order_quantity: number | null;
  bulk_tiers: Array<{ minimum_quantity: number; unit_price_inr: number }>;
  status: SupplierPricingStatus;
  effective_from?: Date;
  effective_until?: Date;
  notes?: string;
  updated_by?: Types.ObjectId;
}

const SupplierPricingSchema = new Schema<ISupplierPricing>(
  {
    supplier_id: { type: Schema.Types.ObjectId, ref: "Supplier", required: true },
    product_id: { type: String, required: true, uppercase: true, trim: true, match: /^KOT\d{3}$/ },
    purchase_price_inr: { type: Number, min: 0, default: null },
    minimum_order_quantity: { type: Number, min: 1, default: null },
    bulk_tiers: [{
      _id: false,
      minimum_quantity: { type: Number, min: 1, required: true },
      unit_price_inr: { type: Number, min: 0, required: true },
    }],
    status: {
      type: String,
      enum: ["pending_confirmation", "confirmed"],
      default: "pending_confirmation",
    },
    effective_from: Date,
    effective_until: Date,
    notes: { type: String, trim: true, maxlength: 1000 },
    updated_by: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { collection: "supplier_pricing", timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

SupplierPricingSchema.index({ supplier_id: 1, product_id: 1, effective_from: -1 });

export const SupplierPricing = model<ISupplierPricing>("SupplierPricing", SupplierPricingSchema);
