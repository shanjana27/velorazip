import { Document, model, Schema, Types } from "mongoose";

export interface IInventoryAdjustment extends Document {
  product_id: string;
  mode: "set" | "adjust";
  quantity_change: number;
  previous_quantity: number | null;
  new_quantity: number;
  reason: string;
  admin_id: Types.ObjectId;
}

const InventoryAdjustmentSchema = new Schema<IInventoryAdjustment>(
  {
    product_id: { type: String, required: true, uppercase: true, index: true },
    mode: { type: String, required: true, enum: ["set", "adjust"] },
    quantity_change: { type: Number, required: true },
    previous_quantity: { type: Number, min: 0, default: null },
    new_quantity: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    admin_id: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { collection: "inventory_adjustments", timestamps: { createdAt: "created_at", updatedAt: false } }
);

InventoryAdjustmentSchema.index({ product_id: 1, created_at: -1 });

export const InventoryAdjustment = model<IInventoryAdjustment>(
  "InventoryAdjustment",
  InventoryAdjustmentSchema
);
