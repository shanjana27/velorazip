from pydantic import BaseModel, Field
from typing import Optional


# ── Recommend ──────────────────────────────────────────────────────────────────

class RecommendRequest(BaseModel):
    occasion: str = Field(..., min_length=1, description="Gifting occasion")
    recipient_type: str = Field(..., min_length=1, description="Type of recipient")
    recipient_count: int = Field(..., ge=1, description="Number of recipients")
    budget_per_person_inr: float = Field(..., gt=0, description="Budget per recipient in INR")
    sustainability_priority: int = Field(3, ge=1, le=5, description="1=low … 5=high")
    preferred_categories: list[str] = Field(default_factory=list)
    preferred_materials: list[str] = Field(default_factory=list)

    model_config = {"json_schema_extra": {"example": {
        "occasion": "Employee recognition",
        "recipient_type": "Employees",
        "recipient_count": 50,
        "budget_per_person_inr": 1000,
        "sustainability_priority": 4,
        "preferred_categories": ["Desk Accessories", "Drinkware"],
        "preferred_materials": ["Coconut shell"],
    }}}


class ProductRecommendation(BaseModel):
    product_id: str
    product_name: str
    category: str
    listed_sale_price_inr: float
    listed_regular_price_inr: float
    material_as_listed: str
    product_type: str
    sustainability_evidence_note: str
    stock_quantity: str
    minimum_order_quantity: str
    custom_branding_available: str
    bulk_availability: str
    product_page_url: str
    relevance_score: float = Field(description="Probability score from Random Forest (0–1)")
    relevance_label: int = Field(description="1 = relevant, 0 = not relevant")
    within_budget: bool
    category_matched: bool
    material_matched: bool
    image_filename: str
    image_url_path: str
    price_usage_note: str
    data_status: str


class RecommendResponse(BaseModel):
    recommendations: list[ProductRecommendation]
    model_name: str
    label_note: str
    total_candidates_scored: int
    request_summary: dict


# ── Optimise Hamper ────────────────────────────────────────────────────────────

class OptimiseRequest(BaseModel):
    recommendations: list[ProductRecommendation] = Field(
        ..., description="Ranked recommendations from /recommend"
    )
    budget_per_person_inr: float = Field(..., gt=0)
    recipient_count: int = Field(..., ge=1)
    min_items: int = Field(1, ge=1, le=10)
    max_items: int = Field(5, ge=1, le=10)
    packaging_cost_inr: float = Field(0.0, ge=0, description="Packaging cost per hamper")
    customisation_cost_inr: float = Field(0.0, ge=0, description="Branding/customisation cost per hamper")
    gst_percent: float = Field(0.0, ge=0, le=100, description="GST percentage to apply")
    preferred_categories: list[str] = Field(default_factory=list)
    preferred_materials: list[str] = Field(default_factory=list)
    allow_over_budget: bool = Field(False, description="Include combinations slightly over product budget")

    model_config = {"json_schema_extra": {"example": {
        "recommendations": [],
        "budget_per_person_inr": 1000,
        "recipient_count": 50,
        "min_items": 2,
        "max_items": 4,
        "packaging_cost_inr": 75,
        "customisation_cost_inr": 0,
        "gst_percent": 0,
        "preferred_categories": ["Desk Accessories", "Drinkware"],
        "preferred_materials": ["Coconut shell"],
    }}}


class HamperOption(BaseModel):
    option_rank: int
    selected_product_ids: list[str]
    selected_products: list[ProductRecommendation]
    product_cost_per_hamper_inr: float
    packaging_cost_inr: float
    customisation_cost_inr: float
    gst_amount_inr: float
    total_cost_per_hamper_inr: float
    total_order_cost_inr: float
    product_budget_remaining_inr: float
    within_budget: bool
    category_count: int
    selection_rationale: str


class OptimiseResponse(BaseModel):
    hamper_options: list[HamperOption]
    product_budget_per_person_inr: float
    overhead_per_hamper_inr: float
    recipient_count: int
    price_note: str
    no_valid_combination_reason: Optional[str] = None


# ── Catalogue ──────────────────────────────────────────────────────────────────

class CatalogueProduct(BaseModel):
    product_id: str
    product_name: str
    category: str
    listed_sale_price_inr: float
    listed_regular_price_inr: float
    material_as_listed: str
    product_type: str
    tags: str
    sustainability_evidence_note: str
    stock_quantity: str
    minimum_order_quantity: str
    custom_branding_available: str
    bulk_availability: str
    stock_status: str
    occasion_tags: str
    product_page_url: str
    price_usage_note: str
    data_status: str
    image_filename: str
    image_url_path: str


class CatalogueResponse(BaseModel):
    products: list[CatalogueProduct]
    total: int
    filters_applied: dict
