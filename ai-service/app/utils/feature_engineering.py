"""
Builds the 12-feature DataFrame required by the model pipeline.

Feature columns (exact names and order from model bundle):
  Numeric:
    budget_per_person_inr, recipient_count, sustainability_priority_1_to_5,
    product_price_inr, price_to_budget_ratio, category_match,
    material_match, within_budget
  Categorical:
    occasion, recipient_type, product_category, product_material

Notes on categorical values:
  - The OneHotEncoder uses handle_unknown='ignore', so unseen values are safely
    zeroed out — no hard failure on novel occasion/recipient_type strings.
  - category_match: exact string match against preferred_categories list.
  - material_match: case-insensitive substring match — e.g. "coconut shell"
    matches "Coconut shell; cotton rope".
  - within_budget: 1 if product price <= budget_per_person_inr.
  - price_to_budget_ratio: clamped to 0.0 when budget is 0 (guard only;
    budget is validated as > 0 at the API layer).
"""
import pandas as pd


FEATURE_COLUMNS = [
    "budget_per_person_inr",
    "recipient_count",
    "sustainability_priority_1_to_5",
    "product_price_inr",
    "price_to_budget_ratio",
    "category_match",
    "material_match",
    "within_budget",
    "occasion",
    "recipient_type",
    "product_category",
    "product_material",
]


def build_feature_rows(
    catalogue: pd.DataFrame,
    occasion: str,
    recipient_type: str,
    recipient_count: int,
    budget_per_person_inr: float,
    sustainability_priority: int,
    preferred_categories: list[str],
    preferred_materials: list[str],
) -> pd.DataFrame:
    """
    Returns a DataFrame with one row per catalogue product, containing all
    12 features required by the trained pipeline. Row order matches catalogue order.
    """
    preferred_categories_lower = [c.lower() for c in preferred_categories]
    preferred_materials_lower = [m.lower() for m in preferred_materials]

    rows = []
    for _, product in catalogue.iterrows():
        price = float(product["listed_sale_price_inr"])
        category = str(product["category"])
        material = str(product["material_as_listed"])

        category_match = 1.0 if category.lower() in preferred_categories_lower else 0.0

        # Substring match: "coconut shell" matches "Coconut shell; cotton rope"
        if preferred_materials_lower:
            material_match = 1.0 if any(
                m in material.lower() for m in preferred_materials_lower
            ) else 0.0
        else:
            material_match = 0.0

        within_budget = 1.0 if price <= budget_per_person_inr else 0.0
        ratio = price / budget_per_person_inr if budget_per_person_inr > 0 else 0.0

        rows.append({
            "budget_per_person_inr": float(budget_per_person_inr),
            "recipient_count": float(recipient_count),
            "sustainability_priority_1_to_5": float(sustainability_priority),
            "product_price_inr": price,
            "price_to_budget_ratio": ratio,
            "category_match": category_match,
            "material_match": material_match,
            "within_budget": within_budget,
            "occasion": occasion,
            "recipient_type": recipient_type,
            "product_category": category,
            "product_material": material,
        })

    return pd.DataFrame(rows, columns=FEATURE_COLUMNS)
