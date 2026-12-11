import { Document, model, Schema, Types } from "mongoose";

export type QuotationStatus =
  | "draft"
  | "pending_review"
  | "under_review"
  | "sent"
  | "accepted"
  | "declined"
  | "expired";

export interface IConfirmedCharge {
  status: "confirmed" | "not_applicable";
  amount_inr: number | null;
}

export interface IFinalQuotationTerms {
  products: Array<{ product_id: string; unit_price_inr: number }>;
  charges: {
    packaging: IConfirmedCharge;
    customisation: IConfirmedCharge;
    ribbon: IConfirmedCharge;
    gift_card: IConfirmedCharge;
    delivery: IConfirmedCharge;
  };
  bulk_discount_inr: number;
  gst: {
    treatment: "exclusive" | "inclusive" | "not_applicable";
    rate_percent: number | null;
    amount_inr: number;
  };
  product_subtotal_inr: number;
  charges_subtotal_inr: number;
  pre_tax_total_inr: number;
  final_total_inr: number;
  per_recipient_inr: number;
  terms_note: string;
  confirmed_by: Types.ObjectId;
  confirmed_at: Date;
}

export interface IQuotation extends Document {
  user_id: Types.ObjectId;
  hamper_id: Types.ObjectId;
  enquiry_id?: Types.ObjectId;
  quotation_reference: string;
  status: QuotationStatus;
  final_terms?: IFinalQuotationTerms;
  final_pdf_path?: string;
  accepted_at?: Date;
  accepted_by?: Types.ObjectId;
  hamper_name: string;
  occasion: string;
  recipient_type: string;
  recipient_count: number;
  budget_per_person_inr: number;
  company_details: {
    legal_name: string;
    contact_person: string;
    email: string;
    phone: string;
    billing_address: string;
    delivery_address: string;
    gstin?: string;
    occasion: string;
    required_delivery_date: string;
    recipient_count: number;
  };
  products: Array<{
    product_id: string;
    product_name: string;
    category: string;
    unit_price_inr: number;
    quantity_per_hamper: number;
    total_quantity: number;
    subtotal_per_hamper_inr: number;
    subtotal_inr: number;
  }>;
  product_positions: Array<{
    product_id: string;
    pos_x: number;
    pos_y: number;
    layer: number;
    manual_position?: boolean;
  }>;
  personalisation: {
    company_name: string;
    company_logo_data_url: string | null;
    ribbon_enabled: boolean;
    ribbon_colour: string;
    ribbon_style: string;
    gift_card_template: string;
    gift_card_message: string;
    gift_card_font: string;
    gift_card_alignment: string;
  };
  pricing: {
    currency: "INR";
    price_basis: "catalogue_listed_prices_only";
    product_subtotal_per_hamper_inr: number;
    product_subtotal_inr: number;
    packaging_charge_inr: null;
    customisation_charge_inr: null;
    delivery_charge_inr: null;
    bulk_discount_inr: null;
    gst_rate_percent: null;
    gst_amount_inr: null;
    estimated_total_inr: number;
    estimated_per_recipient_inr: number;
    estimate_status: "pending_confirmation";
  };
  pdf_path: string;
  price_note: string;
  total_order_price_inr: number;
  generated_at: Date;
}

const CompanyDetailsSchema = new Schema(
  {
    legal_name: { type: String, required: true, trim: true, maxlength: 160 },
    contact_person: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    billing_address: { type: String, required: true, trim: true, maxlength: 500 },
    delivery_address: { type: String, required: true, trim: true, maxlength: 500 },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 15 },
    occasion: { type: String, required: true, trim: true, maxlength: 160 },
    required_delivery_date: { type: String, required: true },
    recipient_count: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const ConfirmedChargeSchema = new Schema(
  {
    status: { type: String, enum: ["confirmed", "not_applicable"], required: true },
    amount_inr: { type: Number, min: 0, default: null },
  },
  { _id: false }
);

const FinalTermsSchema = new Schema<IFinalQuotationTerms>(
  {
    products: [{
      _id: false,
      product_id: { type: String, required: true },
      unit_price_inr: { type: Number, required: true, min: 0 },
    }],
    charges: {
      packaging: { type: ConfirmedChargeSchema, required: true },
      customisation: { type: ConfirmedChargeSchema, required: true },
      ribbon: { type: ConfirmedChargeSchema, required: true },
      gift_card: { type: ConfirmedChargeSchema, required: true },
      delivery: { type: ConfirmedChargeSchema, required: true },
    },
    bulk_discount_inr: { type: Number, required: true, min: 0 },
    gst: {
      treatment: { type: String, enum: ["exclusive", "inclusive", "not_applicable"], required: true },
      rate_percent: { type: Number, min: 0, max: 100, default: null },
      amount_inr: { type: Number, required: true, min: 0 },
    },
    product_subtotal_inr: { type: Number, required: true, min: 0 },
    charges_subtotal_inr: { type: Number, required: true, min: 0 },
    pre_tax_total_inr: { type: Number, required: true, min: 0 },
    final_total_inr: { type: Number, required: true, min: 0 },
    per_recipient_inr: { type: Number, required: true, min: 0 },
    terms_note: { type: String, trim: true, maxlength: 2000, default: "" },
    confirmed_by: { type: Schema.Types.ObjectId, ref: "User", required: true },
    confirmed_at: { type: Date, required: true },
  },
  { _id: false }
);

const QuotationSchema = new Schema<IQuotation>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    hamper_id: { type: Schema.Types.ObjectId, ref: "Hamper", required: true },
    enquiry_id: { type: Schema.Types.ObjectId, ref: "Enquiry" },
    quotation_reference: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ["draft", "pending_review", "under_review", "sent", "accepted", "declined", "expired"],
      default: "draft",
    },
    final_terms: { type: FinalTermsSchema, default: undefined },
    final_pdf_path: { type: String },
    accepted_at: { type: Date },
    accepted_by: { type: Schema.Types.ObjectId, ref: "User" },
    hamper_name: { type: String, required: true, maxlength: 80 },
    occasion: { type: String, required: true, maxlength: 160 },
    recipient_type: { type: String, required: true, maxlength: 120 },
    recipient_count: { type: Number, required: true, min: 1 },
    budget_per_person_inr: { type: Number, required: true, min: 0 },
    company_details: { type: CompanyDetailsSchema, required: true },
    products: [{
      _id: false,
      product_id: { type: String, required: true },
      product_name: { type: String, required: true },
      category: { type: String, default: "" },
      unit_price_inr: { type: Number, required: true, min: 0 },
      quantity_per_hamper: { type: Number, required: true, min: 1 },
      total_quantity: { type: Number, required: true, min: 1 },
      subtotal_per_hamper_inr: { type: Number, required: true, min: 0 },
      subtotal_inr: { type: Number, required: true, min: 0 },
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
      company_name: { type: String, default: "" },
      company_logo_data_url: { type: String, default: null, select: false },
      ribbon_enabled: { type: Boolean, default: false },
      ribbon_colour: { type: String, default: "champagne" },
      ribbon_style: { type: String, default: "classic" },
      gift_card_template: { type: String, default: "ivory" },
      gift_card_message: { type: String, default: "" },
      gift_card_font: { type: String, default: "serif" },
      gift_card_alignment: { type: String, default: "center" },
    },
    pricing: {
      currency: { type: String, enum: ["INR"], default: "INR" },
      price_basis: { type: String, enum: ["catalogue_listed_prices_only"], required: true },
      product_subtotal_per_hamper_inr: { type: Number, required: true, min: 0 },
      product_subtotal_inr: { type: Number, required: true, min: 0 },
      packaging_charge_inr: { type: Number, default: null },
      customisation_charge_inr: { type: Number, default: null },
      delivery_charge_inr: { type: Number, default: null },
      bulk_discount_inr: { type: Number, default: null },
      gst_rate_percent: { type: Number, default: null },
      gst_amount_inr: { type: Number, default: null },
      estimated_total_inr: { type: Number, required: true, min: 0 },
      estimated_per_recipient_inr: { type: Number, required: true, min: 0 },
      estimate_status: { type: String, enum: ["pending_confirmation"], required: true },
    },
    pdf_path: { type: String, required: true },
    price_note: {
      type: String,
      default: "Listed catalogue prices only; bulk pricing, packaging, customisation, delivery, and tax are pending confirmation.",
    },
    total_order_price_inr: { type: Number, required: true, min: 0 },
    generated_at: { type: Date, default: Date.now },
  },
  { collection: "quotations", timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

QuotationSchema.index({ user_id: 1, generated_at: -1 });

export const Quotation = model<IQuotation>("Quotation", QuotationSchema);
