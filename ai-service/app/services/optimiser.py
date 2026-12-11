"""
Hamper optimisation service.

Algorithm:
  1. Filter candidate products from ranked recommendations.
  2. Compute the product budget allowance (budget minus overhead).
  3. Enumerate combinations of size min_items..max_items using itertools.
  4. Score each valid combination on:
       - total relevance score (primary)
       - category diversity (secondary)
       - preference match ratio (tertiary)
  5. Return up to 3 best distinct combinations as HamperOption objects.

Overhead deduction:
  product_budget = budget_per_person_inr - packaging_cost - customisation_cost - gst_on_overhead
  Products must fit within product_budget (unless allow_over_budget=True, which
  allows up to 5% overage for near-miss combinations).
"""
from itertools import combinations
from typing import Optional

from app.models.schemas import ProductRecommendation, HamperOption, OptimiseRequest, OptimiseResponse

PRICE_NOTE = (
    "All prices are listed retail prices (public_listing_snapshot dated 2026-12-09). "
    "Confirm current corporate/bulk pricing with Kottravai before issuing any quotation."
)
MAX_OPTIONS = 3
OVER_BUDGET_TOLERANCE = 0.05  # 5% overage when allow_over_budget=True


def _score_combination(
    combo: tuple[ProductRecommendation, ...],
    preferred_categories: list[str],
    preferred_materials: list[str],
) -> float:
    """Higher is better. Weighted sum of relevance, diversity, preference match."""
    relevance_sum = sum(p.relevance_score for p in combo)
    unique_categories = len({p.category for p in combo})
    pref_cat_lower = [c.lower() for c in preferred_categories]
    pref_mat_lower = [m.lower() for m in preferred_materials]

    cat_match = sum(1 for p in combo if p.category.lower() in pref_cat_lower)
    mat_match = sum(1 for p in combo if any(m in p.material_as_listed.lower() for m in pref_mat_lower))

    n = len(combo)
    diversity_bonus = (unique_categories - 1) / max(n - 1, 1) if n > 1 else 0.0
    pref_ratio = (cat_match + mat_match) / (2 * n)

    return (relevance_sum / n) * 0.6 + diversity_bonus * 0.25 + pref_ratio * 0.15


def _build_rationale(
    combo: tuple[ProductRecommendation, ...],
    product_budget: float,
    preferred_categories: list[str],
    preferred_materials: list[str],
) -> str:
    cats = sorted({p.category for p in combo})
    matched_cats = [p.product_id for p in combo if p.category in preferred_categories]
    matched_mats = [p.product_id for p in combo if any(
        m.lower() in p.material_as_listed.lower() for m in preferred_materials
    )]
    parts = [
        f"{len(combo)} product(s) across {len(cats)} category/categories: {', '.join(cats)}.",
        f"Total product cost ₹{sum(p.listed_sale_price_inr for p in combo):,.0f} "
        f"within product budget ₹{product_budget:,.0f}.",
    ]
    if matched_cats:
        parts.append(f"Category preference matched: {', '.join(matched_cats)}.")
    if matched_mats:
        parts.append(f"Material preference matched: {', '.join(matched_mats)}.")
    avg_rel = sum(p.relevance_score for p in combo) / len(combo)
    parts.append(f"Average AI relevance score: {avg_rel:.2f}.")
    return " ".join(parts)


def optimise_hamper(req: OptimiseRequest) -> OptimiseResponse:
    # ── 1. Compute overhead and product budget ─────────────────────────────────
    gst_on_overhead = (req.packaging_cost_inr + req.customisation_cost_inr) * req.gst_percent / 100
    overhead_per_hamper = req.packaging_cost_inr + req.customisation_cost_inr + gst_on_overhead
    product_budget = req.budget_per_person_inr - overhead_per_hamper

    if product_budget <= 0:
        return OptimiseResponse(
            hamper_options=[],
            product_budget_per_person_inr=product_budget,
            overhead_per_hamper_inr=overhead_per_hamper,
            recipient_count=req.recipient_count,
            price_note=PRICE_NOTE,
            no_valid_combination_reason=(
                f"Overhead costs (₹{overhead_per_hamper:,.0f}) exceed or equal the total budget "
                f"(₹{req.budget_per_person_inr:,.0f}), leaving no product budget."
            ),
        )

    budget_ceiling = product_budget * (1 + OVER_BUDGET_TOLERANCE) if req.allow_over_budget else product_budget

    # ── 2. Filter candidates ───────────────────────────────────────────────────
    # Only use products that individually fit within the product budget
    candidates = [p for p in req.recommendations if p.listed_sale_price_inr <= budget_ceiling]

    if not candidates:
        return OptimiseResponse(
            hamper_options=[],
            product_budget_per_person_inr=product_budget,
            overhead_per_hamper_inr=overhead_per_hamper,
            recipient_count=req.recipient_count,
            price_note=PRICE_NOTE,
            no_valid_combination_reason=(
                f"No products fit within the product budget of ₹{product_budget:,.0f} "
                f"(total budget ₹{req.budget_per_person_inr:,.0f} minus overhead ₹{overhead_per_hamper:,.0f})."
            ),
        )

    # ── 3. Enumerate and score combinations ────────────────────────────────────
    min_n = max(1, req.min_items)
    max_n = min(req.max_items, len(candidates))

    scored: list[tuple[float, tuple[ProductRecommendation, ...]]] = []

    for n in range(min_n, max_n + 1):
        for combo in combinations(candidates, n):
            total_price = sum(p.listed_sale_price_inr for p in combo)
            if total_price > budget_ceiling:
                continue
            score = _score_combination(combo, req.preferred_categories, req.preferred_materials)
            scored.append((score, combo))

    if not scored:
        return OptimiseResponse(
            hamper_options=[],
            product_budget_per_person_inr=product_budget,
            overhead_per_hamper_inr=overhead_per_hamper,
            recipient_count=req.recipient_count,
            price_note=PRICE_NOTE,
            no_valid_combination_reason=(
                f"No valid product combination fits within the product budget of "
                f"₹{product_budget:,.0f} for {min_n}–{max_n} items."
            ),
        )

    # Sort descending by score
    scored.sort(key=lambda x: x[0], reverse=True)

    # ── 4. Deduplicate and pick top MAX_OPTIONS ────────────────────────────────
    seen_id_sets: list[frozenset] = []
    options: list[HamperOption] = []

    for score, combo in scored:
        id_set = frozenset(p.product_id for p in combo)
        if id_set in seen_id_sets:
            continue
        seen_id_sets.append(id_set)

        product_cost = sum(p.listed_sale_price_inr for p in combo)
        gst_on_products = product_cost * req.gst_percent / 100
        total_per_hamper = product_cost + overhead_per_hamper + gst_on_products
        total_order = total_per_hamper * req.recipient_count

        options.append(HamperOption(
            option_rank=len(options) + 1,
            selected_product_ids=[p.product_id for p in combo],
            selected_products=list(combo),
            product_cost_per_hamper_inr=round(product_cost, 2),
            packaging_cost_inr=round(req.packaging_cost_inr, 2),
            customisation_cost_inr=round(req.customisation_cost_inr, 2),
            gst_amount_inr=round(gst_on_products + gst_on_overhead, 2),
            total_cost_per_hamper_inr=round(total_per_hamper, 2),
            total_order_cost_inr=round(total_order, 2),
            product_budget_remaining_inr=round(product_budget - product_cost, 2),
            within_budget=total_per_hamper <= req.budget_per_person_inr,
            category_count=len({p.category for p in combo}),
            selection_rationale=_build_rationale(
                combo, product_budget, req.preferred_categories, req.preferred_materials
            ),
        ))

        if len(options) >= MAX_OPTIONS:
            break

    return OptimiseResponse(
        hamper_options=options,
        product_budget_per_person_inr=round(product_budget, 2),
        overhead_per_hamper_inr=round(overhead_per_hamper, 2),
        recipient_count=req.recipient_count,
        price_note=PRICE_NOTE,
    )
