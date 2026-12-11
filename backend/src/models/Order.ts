import { Document, model, Schema, Types } from "mongoose";

export type OrderStatus =
  | "placed"
  | "processing"
  | "preparing"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export interface IOrder extends Document {
  user_id: Types.ObjectId;
  hamper_id: Types.ObjectId;
  quotation_id?: Types.ObjectId;
  enquiry_id?: Types.ObjectId;
  order_reference?: string;
  recipient_count: number;
  unit_price_inr: number;
  total_price_inr: number;
  status: OrderStatus;
  status_history?: Array<{
    status: OrderStatus;
    changed_at: Date;
    customer_note?: string;
  }>;
  tracking_number?: string;
  courier_name?: string;
  estimated_delivery_date?: Date;
  order_snapshot?: {
    hamper_name: string;
    occasion: string;
    recipient_count: number;
    products: Array<{
      product_id: string;
      product_name: string;
      unit_price_inr: number;
      quantity_per_hamper: number;
      total_quantity: number;
      subtotal_inr: number;
    }>;
    product_positions: Array<{
      product_id: string;
      pos_x: number;
      pos_y: number;
      layer: number;
      manual_position?: boolean;
    }>;
    personalisation: Record<string, unknown>;
    company_details: Record<string, unknown>;
  };
  confirmed_at?: Date;
  confirmed_by?: Types.ObjectId;
}

const OrderStatusHistorySchema = new Schema(
  {
    status: {
      type: String,
      enum: ["placed", "processing", "preparing", "shipped", "out_for_delivery", "delivered", "cancelled"],
      required: true,
    },
    changed_at: { type: Date, required: true },
    customer_note: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true },
    hamper_id: { type: Schema.Types.ObjectId, ref: "Hamper", required: true },
    quotation_id: { type: Schema.Types.ObjectId, ref: "Quotation" },
    enquiry_id: { type: Schema.Types.ObjectId, ref: "Enquiry" },
    order_reference: { type: String, trim: true },
    order_snapshot: {
      hamper_name: { type: String, maxlength: 80 },
      occasion: { type: String, maxlength: 160 },
      recipient_count: { type: Number, min: 1 },
      products: [{
        _id: false,
        product_id: String,
        product_name: String,
        unit_price_inr: { type: Number, min: 0 },
        quantity_per_hamper: { type: Number, min: 1 },
        total_quantity: { type: Number, min: 1 },
        subtotal_inr: { type: Number, min: 0 },
      }],
      product_positions: [{
        _id: false,
        product_id: String,
        pos_x: Number,
        pos_y: Number,
        layer: Number,
        manual_position: Boolean,
      }],
      personalisation: { type: Schema.Types.Mixed },
      company_details: { type: Schema.Types.Mixed },
    },
    confirmed_at: Date,
    confirmed_by: { type: Schema.Types.ObjectId, ref: "User" },
    recipient_count: { type: Number, required: true, min: 1 },
    unit_price_inr: { type: Number, required: true, min: 0 },
    total_price_inr: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["placed", "processing", "preparing", "shipped", "out_for_delivery", "delivered", "cancelled"],
      default: "placed",
    },
    status_history: { type: [OrderStatusHistorySchema], default: undefined },
    tracking_number: { type: String, trim: true, maxlength: 120 },
    courier_name: { type: String, trim: true, maxlength: 120 },
    estimated_delivery_date: Date,
  },
  { collection: "orders", timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

OrderSchema.index({ user_id: 1, created_at: -1 });
OrderSchema.index({ status: 1, created_at: -1 });
OrderSchema.index({ order_reference: 1 }, { unique: true, sparse: true });
OrderSchema.index({ quotation_id: 1 }, { unique: true, sparse: true });

export const Order = model<IOrder>("Order", OrderSchema);
