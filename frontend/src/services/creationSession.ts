import type {
  HamperOption,
  HamperRequest,
  OptimiseHamperRequest,
  OptimiseHamperResponse,
  RecommendResponse,
} from "@/types";

export const requirementsDraftStorageKey = "velora-requirements-draft";
const recommendationRequestStorageKey = "velora-recommendation-request";
const recommendationFlowStorageKey = "velora-recommendation-flow";

export type RequirementsDraft = {
  step: number;
  occasion: string;
  otherOccasion: string;
  recipientType: string;
  recipientCount: string;
  recipientDescription: string;
  budgetMode: "per-person" | "total";
  budgetAmount: string;
  preferredCategories: string[];
  preferredMaterials: string[];
  sustainabilityPriority: number;
  packagingPreference: string;
  ribbonPreference: string;
  giftCard: boolean;
  giftCardMessage: string;
  companyLogo: boolean;
};

export interface SelectedHamper {
  option: HamperOption;
  productQuantities: Array<{
    product_id: string;
    quantity_per_hamper: number;
    total_quantity: number;
  }>;
}

export interface RecommendationFlow {
  request: HamperRequest;
  recommendations: RecommendResponse | null;
  optimisationRequest: OptimiseHamperRequest | null;
  optimisation: OptimiseHamperResponse | null;
  selectedHamper: SelectedHamper | null;
  comparedOptionRanks: number[];
}

export const createEmptyRequirementsDraft = (): RequirementsDraft => ({
  step: 0,
  occasion: "",
  otherOccasion: "",
  recipientType: "",
  recipientCount: "",
  recipientDescription: "",
  budgetMode: "per-person",
  budgetAmount: "",
  preferredCategories: [],
  preferredMaterials: [],
  sustainabilityPriority: 3,
  packagingPreference: "",
  ribbonPreference: "",
  giftCard: false,
  giftCardMessage: "",
  companyLogo: false,
});

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isRequirementsDraft(value: unknown): value is RequirementsDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<RequirementsDraft>;
  return (
    Number.isInteger(draft.step) &&
    Number(draft.step) >= 0 &&
    Number(draft.step) <= 5 &&
    typeof draft.occasion === "string" &&
    typeof draft.otherOccasion === "string" &&
    typeof draft.recipientType === "string" &&
    typeof draft.recipientCount === "string" &&
    typeof draft.recipientDescription === "string" &&
    (draft.budgetMode === "per-person" || draft.budgetMode === "total") &&
    typeof draft.budgetAmount === "string" &&
    isStringArray(draft.preferredCategories) &&
    isStringArray(draft.preferredMaterials) &&
    typeof draft.sustainabilityPriority === "number" &&
    typeof draft.packagingPreference === "string" &&
    typeof draft.ribbonPreference === "string" &&
    typeof draft.giftCard === "boolean" &&
    typeof draft.giftCardMessage === "string" &&
    typeof draft.companyLogo === "boolean"
  );
}

function isRecommendationRequest(value: unknown): value is HamperRequest {
  if (!value || typeof value !== "object") return false;
  const request = value as Partial<HamperRequest>;
  return (
    typeof request.occasion === "string" && request.occasion.trim() !== "" &&
    typeof request.recipient_type === "string" && request.recipient_type.trim() !== "" &&
    Number.isInteger(request.recipient_count) && Number(request.recipient_count) > 0 &&
    typeof request.budget_per_person_inr === "number" &&
    Number.isFinite(request.budget_per_person_inr) && request.budget_per_person_inr > 0 &&
    typeof request.sustainability_priority === "number" &&
    request.sustainability_priority >= 1 && request.sustainability_priority <= 5 &&
    isStringArray(request.preferred_categories) &&
    isStringArray(request.preferred_materials)
  );
}

function isProductRecommendation(value: unknown): value is RecommendResponse["recommendations"][number] {
  if (!value || typeof value !== "object") return false;
  const product = value as Partial<RecommendResponse["recommendations"][number]>;
  return (
    typeof product.product_id === "string" &&
    typeof product.product_name === "string" &&
    typeof product.category === "string" &&
    typeof product.listed_sale_price_inr === "number" &&
    typeof product.listed_regular_price_inr === "number" &&
    typeof product.material_as_listed === "string" &&
    typeof product.product_type === "string" &&
    typeof product.sustainability_evidence_note === "string" &&
    typeof product.stock_quantity === "string" &&
    typeof product.minimum_order_quantity === "string" &&
    typeof product.custom_branding_available === "string" &&
    typeof product.bulk_availability === "string" &&
    typeof product.image_filename === "string" &&
    typeof product.image_url_path === "string" &&
    typeof product.product_page_url === "string" &&
    typeof product.price_usage_note === "string" &&
    typeof product.data_status === "string" &&
    typeof product.relevance_score === "number" &&
    typeof product.relevance_label === "number" &&
    typeof product.within_budget === "boolean" &&
    typeof product.category_matched === "boolean" &&
    typeof product.material_matched === "boolean"
  );
}

function isRecommendResponse(value: unknown): value is RecommendResponse {
  if (!value || typeof value !== "object") return false;
  const response = value as Partial<RecommendResponse>;
  return (
    Array.isArray(response.recommendations) &&
    response.recommendations.every(isProductRecommendation) &&
    typeof response.model_name === "string" &&
    typeof response.label_note === "string" &&
    typeof response.total_candidates_scored === "number" &&
    Boolean(response.request_summary && typeof response.request_summary === "object")
  );
}

function isHamperOption(value: unknown): value is HamperOption {
  if (!value || typeof value !== "object") return false;
  const option = value as Partial<HamperOption>;
  return (
    typeof option.option_rank === "number" &&
    isStringArray(option.selected_product_ids) &&
    Array.isArray(option.selected_products) &&
    option.selected_products.every(isProductRecommendation) &&
    typeof option.product_cost_per_hamper_inr === "number" &&
    typeof option.packaging_cost_inr === "number" &&
    typeof option.customisation_cost_inr === "number" &&
    typeof option.gst_amount_inr === "number" &&
    typeof option.total_cost_per_hamper_inr === "number" &&
    typeof option.total_order_cost_inr === "number" &&
    typeof option.product_budget_remaining_inr === "number" &&
    typeof option.within_budget === "boolean" &&
    typeof option.category_count === "number" &&
    typeof option.selection_rationale === "string"
  );
}

function isOptimiseResponse(value: unknown): value is OptimiseHamperResponse {
  if (!value || typeof value !== "object") return false;
  const response = value as Partial<OptimiseHamperResponse>;
  return (
    Array.isArray(response.hamper_options) &&
    response.hamper_options.every(isHamperOption) &&
    typeof response.product_budget_per_person_inr === "number" &&
    typeof response.overhead_per_hamper_inr === "number" &&
    typeof response.recipient_count === "number" &&
    typeof response.price_note === "string"
  );
}

function isOptimiseRequest(value: unknown): value is OptimiseHamperRequest {
  if (!value || typeof value !== "object") return false;
  const request = value as Partial<OptimiseHamperRequest>;
  return (
    Array.isArray(request.recommendations) &&
    request.recommendations.every(isProductRecommendation) &&
    typeof request.budget_per_person_inr === "number" &&
    typeof request.recipient_count === "number" &&
    (request.min_items === undefined || typeof request.min_items === "number") &&
    (request.max_items === undefined || typeof request.max_items === "number") &&
    (request.preferred_categories === undefined || isStringArray(request.preferred_categories)) &&
    (request.preferred_materials === undefined || isStringArray(request.preferred_materials)) &&
    (request.allow_over_budget === undefined || typeof request.allow_over_budget === "boolean")
  );
}

function isSelectedHamper(value: unknown): value is SelectedHamper {
  if (!value || typeof value !== "object") return false;
  const selected = value as Partial<SelectedHamper>;
  return (
    isHamperOption(selected.option) &&
    Array.isArray(selected.productQuantities) &&
    selected.productQuantities.every((item) =>
      Boolean(item) &&
      typeof item.product_id === "string" &&
      Number.isInteger(item.quantity_per_hamper) &&
      item.quantity_per_hamper > 0 &&
      Number.isInteger(item.total_quantity) &&
      item.total_quantity > 0
    )
  );
}

export function readRequirementsDraft(): { draft: RequirementsDraft | null; warning: string } {
  try {
    const stored = window.sessionStorage.getItem(requirementsDraftStorageKey);
    if (!stored) return { draft: null, warning: "" };

    const value: unknown = JSON.parse(stored);
    if (isRequirementsDraft(value)) return { draft: value, warning: "" };
    return { draft: null, warning: "The saved requirements draft is incomplete. Please review your brief again." };
  } catch {
    return { draft: null, warning: "The requirements draft could not be restored from this browser session." };
  }
}

export function writeRequirementsDraft(draft: RequirementsDraft) {
  window.sessionStorage.setItem(requirementsDraftStorageKey, JSON.stringify(draft));
}

export function writeRecommendationRequest(request: HamperRequest) {
  window.sessionStorage.setItem(recommendationRequestStorageKey, JSON.stringify(request));
}

export function readRecommendationRequest(): HamperRequest | null {
  try {
    const stored = window.sessionStorage.getItem(recommendationRequestStorageKey);
    if (!stored) return null;
    const value: unknown = JSON.parse(stored);
    return isRecommendationRequest(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearRecommendationFlow() {
  window.sessionStorage.removeItem(recommendationRequestStorageKey);
  window.sessionStorage.removeItem(recommendationFlowStorageKey);
}

export function createRecommendationFlow(request: HamperRequest): RecommendationFlow {
  return {
    request,
    recommendations: null,
    optimisationRequest: null,
    optimisation: null,
    selectedHamper: null,
    comparedOptionRanks: [],
  };
}

export function readRecommendationFlow(): RecommendationFlow | null {
  try {
    const stored = window.sessionStorage.getItem(recommendationFlowStorageKey);
    if (!stored) return null;
    const value: unknown = JSON.parse(stored);
    if (!value || typeof value !== "object") return null;

    const flow = value as Partial<RecommendationFlow>;
    if (
      !isRecommendationRequest(flow.request) ||
      !(flow.recommendations === null || isRecommendResponse(flow.recommendations)) ||
      !(flow.optimisationRequest === null || isOptimiseRequest(flow.optimisationRequest)) ||
      !(flow.optimisation === null || isOptimiseResponse(flow.optimisation)) ||
      !(flow.selectedHamper === null || isSelectedHamper(flow.selectedHamper)) ||
      !Array.isArray(flow.comparedOptionRanks) ||
      !flow.comparedOptionRanks.every((rank) => Number.isInteger(rank))
    ) {
      return null;
    }

    return flow as RecommendationFlow;
  } catch {
    return null;
  }
}

export function writeRecommendationFlow(flow: RecommendationFlow) {
  window.sessionStorage.setItem(recommendationFlowStorageKey, JSON.stringify(flow));
}
