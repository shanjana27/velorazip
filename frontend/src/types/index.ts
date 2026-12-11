// Matches the product catalogue columns exactly
export interface Product {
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
  image_url_path?: string;
  product_page_url: string;
  price_usage_note: string;
  data_status: string;
}

export interface ProductRecommendation extends Pick<
  Product,
  | "product_id"
  | "product_name"
  | "category"
  | "listed_sale_price_inr"
  | "listed_regular_price_inr"
  | "material_as_listed"
  | "product_type"
  | "sustainability_evidence_note"
  | "stock_quantity"
  | "minimum_order_quantity"
  | "custom_branding_available"
  | "bulk_availability"
  | "image_filename"
  | "image_url_path"
  | "product_page_url"
  | "price_usage_note"
  | "data_status"
> {
  image_url_path: string;
  relevance_score: number;
  relevance_label: number;
  within_budget: boolean;
  category_matched: boolean;
  material_matched: boolean;
}

export interface HamperRequest {
  occasion: string;
  recipient_type: string;
  recipient_count: number;
  budget_per_person_inr: number;
  sustainability_priority: number;
  preferred_categories: string[];
  preferred_materials: string[];
}

export interface HamperConfig extends HamperRequest {
  name?: string;
  selected_products: string[];
  product_quantities?: Array<{
    product_id: string;
    quantity_per_hamper: number;
  }>;
  packaging_cost_inr?: number;
  customisation_cost_inr?: number;
  gst_percent?: number;
  packaging?: string;
  ribbon_colour?: string;
  gift_card_message?: string;
  product_positions?: Array<{
    product_id: string;
    pos_x: number;
    pos_y: number;
    layer: number;
    manual_position?: boolean;
  }>;
  personalisation?: PersonalisationConfig;
  status?: "draft" | "confirmed" | "quoted";
  total_price_per_hamper_inr?: number;
}

export interface PersonalisationConfig {
  company_name: string;
  company_logo_data_url: string | null;
  ribbon_enabled: boolean;
  ribbon_colour: "champagne" | "burgundy" | "blush" | "ivory";
  ribbon_style: "classic" | "double" | "minimal";
  gift_card_template: "ivory" | "champagne" | "burgundy";
  gift_card_message: string;
  gift_card_font: "serif" | "sans" | "script";
  gift_card_alignment: "left" | "center" | "right";
}

export interface SavedHamper extends Partial<HamperConfig> {
  id: string;
  _id?: string;
  updated_at: string;
  created_at?: string;
  total_price_per_hamper_inr?: number;
  personalisation?: PersonalisationConfig & { company_logo_uploaded?: boolean };
}

export interface RecommendResponse {
  recommendations: ProductRecommendation[];
  model_name: string;
  label_note: string;
  total_candidates_scored: number;
  request_summary: Record<string, unknown>;
}

export interface OptimiseHamperRequest {
  recommendations: ProductRecommendation[];
  budget_per_person_inr: number;
  recipient_count: number;
  min_items?: number;
  max_items?: number;
  packaging_cost_inr?: number;
  customisation_cost_inr?: number;
  gst_percent?: number;
  preferred_categories?: string[];
  preferred_materials?: string[];
  allow_over_budget?: boolean;
}

export interface HamperOption {
  option_rank: number;
  selected_product_ids: string[];
  selected_products: ProductRecommendation[];
  product_cost_per_hamper_inr: number;
  packaging_cost_inr: number;
  customisation_cost_inr: number;
  gst_amount_inr: number;
  total_cost_per_hamper_inr: number;
  total_order_cost_inr: number;
  product_budget_remaining_inr: number;
  within_budget: boolean;
  category_count: number;
  selection_rationale: string;
}

export interface OptimiseHamperResponse {
  hamper_options: HamperOption[];
  product_budget_per_person_inr: number;
  overhead_per_hamper_inr: number;
  recipient_count: number;
  price_note: string;
  no_valid_combination_reason?: string | null;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: "customer" | "admin";
  company_name?: string;
  phone?: string;
  company_address?: string;
  delivery_address?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface QuotationRecord {
  _id: string;
  quotation_reference?: string;
  status?: "draft" | "pending_review" | "under_review" | "sent" | "accepted" | "declined" | "expired";
  hamper_id: string;
  hamper_name?: string;
  occasion?: string;
  recipient_type?: string;
  recipient_count?: number;
  budget_per_person_inr?: number;
  company_details?: CompanyQuotationDetails;
  products?: QuotationProduct[];
  product_positions?: NonNullable<HamperConfig["product_positions"]>;
  personalisation?: PersonalisationConfig;
  pricing?: QuotationPricing;
  pdf_path: string;
  price_note: string;
  total_order_price_inr: number;
  generated_at: string;
  final_pdf_path?: string;
  final_terms?: {
    products: Array<{ product_id: string; unit_price_inr: number }>;
    charges: Record<string, { status: "confirmed" | "not_applicable"; amount_inr: number | null }>;
    bulk_discount_inr: number;
    gst: { treatment: "exclusive" | "inclusive" | "not_applicable"; rate_percent: number | null; amount_inr: number };
    product_subtotal_inr: number;
    charges_subtotal_inr: number;
    pre_tax_total_inr: number;
    final_total_inr: number;
    per_recipient_inr: number;
    terms_note: string;
    confirmed_at: string;
  };
}

export interface CompanyQuotationDetails {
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
}

export interface QuotationProduct {
  product_id: string;
  product_name: string;
  category: string;
  unit_price_inr: number;
  quantity_per_hamper: number;
  total_quantity: number;
  subtotal_per_hamper_inr: number;
  subtotal_inr: number;
}

export interface QuotationPricing {
  currency: "INR";
  price_basis: "catalogue_listed_prices_only";
  product_subtotal_per_hamper_inr: number;
  product_subtotal_inr: number;
  packaging_charge_inr: number | null;
  customisation_charge_inr: number | null;
  delivery_charge_inr: number | null;
  bulk_discount_inr: number | null;
  gst_rate_percent: number | null;
  gst_amount_inr: number | null;
  estimated_total_inr: number;
  estimated_per_recipient_inr: number;
  estimate_status: "pending_confirmation";
}

export interface EnquiryRecord {
  _id: string;
  enquiry_reference: string;
  quotation_id: string;
  hamper_id: string;
  quotation_reference: string;
  status: "pending_review" | "in_review" | "awaiting_customer_info" | "responded" | "accepted" | "declined" | "closed";
  public_response?: string;
  submitted_at: string;
}

export type FeedbackCategory = "product_quality" | "hamper_design" | "delivery" | "overall_experience";

export interface CustomerFeedback {
  _id: string;
  category?: FeedbackCategory;
  rating?: number;
  comments?: string;
  occasion?: string;
  budget_per_person?: number;
  recipient_count?: number;
  overall_rating?: number;
  product_satisfaction?: number;
  design_satisfaction?: number;
  feedback_comments?: string;
  submitted_at: string;
  review_status?: "received" | "reviewed";
  admin_response?: string;
}

export interface OrderHamperSummary {
  _id: string;
  name?: string;
  occasion?: string;
  recipient_type?: string;
  recipient_count?: number;
  budget_per_person_inr?: number;
  selected_products?: string[];
  product_quantities?: Array<{ product_id: string; quantity_per_hamper: number }>;
  personalisation?: PersonalisationConfig;
}

export interface OrderQuotationSummary {
  _id: string;
  quotation_reference?: string;
  status?: QuotationRecord["status"];
  company_details?: CompanyQuotationDetails;
}

export interface OrderStatusUpdate {
  status: string;
  changed_at: string;
  customer_note?: string;
}

export interface OrderRecord {
  _id: string;
  order_reference?: string;
  hamper_id: string | OrderHamperSummary | null;
  quotation_id?: string | OrderQuotationSummary | null;
  enquiry_id?: string | { _id: string; status?: string; created_at?: string } | null;
  recipient_count: number;
  unit_price_inr: number;
  total_price_inr: number;
  status: string;
  status_history?: OrderStatusUpdate[];
  tracking_number?: string;
  courier_name?: string;
  estimated_delivery_date?: string;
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
    product_positions: NonNullable<HamperConfig["product_positions"]>;
    personalisation: PersonalisationConfig;
    company_details: CompanyQuotationDetails;
  };
  created_at: string;
  updated_at: string;
}
