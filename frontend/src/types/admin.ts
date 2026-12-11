import type {
  CompanyQuotationDetails,
  CustomerFeedback,
  EnquiryRecord,
  OrderRecord,
  Product,
  QuotationRecord,
  User,
} from "@/types";

export interface AdminPagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface AdminOverview {
  metrics: {
    customers: number;
    saved_hampers: number;
    quotations: number;
    quotations_pending_review: number;
    enquiries: number;
    enquiries_pending_review: number;
    orders: number;
    active_orders: number;
    feedback: number;
    products: number;
    active_products: number;
    stock_counts_known: number;
    low_stock_products: number;
  };
  recent: {
    quotations: Array<Pick<QuotationRecord, "_id" | "quotation_reference" | "status" | "hamper_name" | "recipient_count" | "generated_at"> & {
      company_details?: Pick<CompanyQuotationDetails, "legal_name">;
    }>;
    orders: Array<Pick<OrderRecord, "_id" | "order_reference" | "status" | "recipient_count" | "total_price_inr" | "created_at">>;
    enquiries: Array<Pick<EnquiryRecord, "_id" | "enquiry_reference" | "status" | "quotation_reference" | "submitted_at">>;
  };
}

export interface AdminProduct extends Product {
  _id: string;
  active: boolean;
  source: "ai_catalogue" | "admin";
  inventory: { available_quantity: number | null; low_stock_threshold: number | null };
  created_at: string;
  updated_at: string;
}

export interface AdminSupplier {
  _id: string;
  name: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
  active: boolean;
  created_at: string;
}

export interface AdminSupplierPricing {
  _id: string;
  supplier_id: string | Pick<AdminSupplier, "_id" | "name" | "active">;
  product_id: string;
  purchase_price_inr: number | null;
  minimum_order_quantity: number | null;
  status: "pending_confirmation" | "confirmed";
  bulk_tiers: Array<{ minimum_quantity: number; unit_price_inr: number }>;
  notes?: string;
  updated_at: string;
}

export type AdminCharge = { status: "confirmed"; amount_inr: number } | { status: "not_applicable"; amount_inr: null };
export interface AdminFinalTerms {
  products: Array<{ product_id: string; unit_price_inr: number }>;
  charges: Record<"packaging" | "customisation" | "ribbon" | "gift_card" | "delivery", AdminCharge>;
  bulk_discount_inr: number;
  gst: { treatment: "exclusive" | "inclusive" | "not_applicable"; rate_percent: number | null; amount_inr: number };
  product_subtotal_inr: number;
  charges_subtotal_inr: number;
  pre_tax_total_inr: number;
  final_total_inr: number;
  per_recipient_inr: number;
  terms_note: string;
  confirmed_at: string;
}

export interface AdminQuotation extends QuotationRecord {
  user_id: Pick<User, "id" | "name" | "email" | "company_name"> | string;
  final_terms?: AdminFinalTerms;
  final_pdf_path?: string;
}

export interface AdminEnquiry extends Omit<EnquiryRecord, "quotation_id"> {
  status: "pending_review" | "in_review" | "awaiting_customer_info" | "responded" | "accepted" | "declined" | "closed";
  quotation_id: string | AdminQuotation;
  public_response?: string;
  user_id?: Pick<User, "id" | "name" | "email" | "company_name"> | string;
}

export interface AdminOrder extends OrderRecord {
  user_id: Pick<User, "id" | "name" | "email" | "company_name"> | string;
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
    product_positions: NonNullable<import("@/types").HamperConfig["product_positions"]>;
    personalisation: import("@/types").PersonalisationConfig;
    company_details: import("@/types").CompanyQuotationDetails;
  };
}

export interface AdminFeedback extends CustomerFeedback {
  user_id: Pick<User, "id" | "name" | "email" | "company_name"> | string;
  review_status: "received" | "reviewed";
  admin_response?: string;
}

export interface AdminCustomer extends Omit<User, "id"> {
  id?: string;
  _id: string;
  created_at: string;
  updated_at: string;
}

export interface AdminCommercialRule {
  _id: string;
  key: "packaging" | "customisation" | "ribbon" | "gift_card" | "delivery" | "gst";
  status: "pending_confirmation" | "confirmed" | "not_applicable";
  amount_inr?: number | null;
  rate_percent?: number | null;
  notes?: string;
  updated_at: string;
}

export interface AdminAuditEvent {
  _id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  previous_values?: Record<string, unknown>;
  new_values?: Record<string, unknown>;
  admin_id?: Pick<User, "name" | "email">;
  created_at: string;
}
