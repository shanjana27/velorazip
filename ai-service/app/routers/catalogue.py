import logging
from fastapi import APIRouter, HTTPException, Query
from typing import Optional
from app.models.schemas import CatalogueProduct, CatalogueResponse
from app.services.catalogue_loader import get_catalogue

router = APIRouter(prefix="/catalogue", tags=["catalogue"])
logger = logging.getLogger(__name__)


def _row_to_product(row) -> CatalogueProduct:
    return CatalogueProduct(
        product_id=str(row["product_id"]),
        product_name=str(row["product_name"]),
        category=str(row["category"]),
        listed_sale_price_inr=float(row["listed_sale_price_inr"]),
        listed_regular_price_inr=float(row["listed_regular_price_inr"]),
        material_as_listed=str(row["material_as_listed"]),
        product_type=str(row["product_type"]),
        tags=str(row.get("tags", "")),
        sustainability_evidence_note=str(row["sustainability_evidence_note"]),
        stock_quantity=str(row["stock_quantity"]),
        minimum_order_quantity=str(row["minimum_order_quantity"]),
        custom_branding_available=str(row["custom_branding_available"]),
        bulk_availability=str(row["bulk_availability"]),
        stock_status=str(row["stock_status"]),
        occasion_tags=str(row["occasion_tags"]),
        product_page_url=str(row.get("product_page_url", "")),
        price_usage_note=str(row["price_usage_note"]),
        data_status=str(row["data_status"]),
        image_filename=str(row["image_filename"]),
        image_url_path=str(row["image_url_path"]),
    )


@router.get(
    "",
    response_model=CatalogueResponse,
    summary="List all products with optional filters",
)
def list_catalogue(
    category: Optional[str] = Query(None, description="Filter by exact category name"),
    material: Optional[str] = Query(None, description="Filter by material (substring, case-insensitive)"),
    min_price: Optional[float] = Query(None, ge=0, description="Minimum listed sale price (INR)"),
    max_price: Optional[float] = Query(None, ge=0, description="Maximum listed sale price (INR)"),
):
    try:
        df = get_catalogue()
    except Exception as exc:
        logger.error("Catalogue listing failed (%s).", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Catalogue is unavailable.")

    filters_applied: dict = {}

    if category:
        df = df[df["category"].str.lower() == category.lower()]
        filters_applied["category"] = category

    if material:
        df = df[df["material_as_listed"].str.lower().str.contains(material.lower(), na=False)]
        filters_applied["material"] = material

    if min_price is not None:
        df = df[df["listed_sale_price_inr"] >= min_price]
        filters_applied["min_price"] = min_price

    if max_price is not None:
        df = df[df["listed_sale_price_inr"] <= max_price]
        filters_applied["max_price"] = max_price

    products = [_row_to_product(row) for _, row in df.iterrows()]

    return CatalogueResponse(
        products=products,
        total=len(products),
        filters_applied=filters_applied,
    )


@router.get(
    "/{product_id}",
    response_model=CatalogueProduct,
    summary="Get a single product by ID",
)
def get_product(product_id: str):
    try:
        df = get_catalogue()
    except Exception as exc:
        logger.error("Catalogue lookup failed (%s).", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Catalogue is unavailable.")

    match = df[df["product_id"].str.upper() == product_id.upper()]
    if match.empty:
        raise HTTPException(
            status_code=404,
            detail=f"Product '{product_id}' was not found in the current catalogue.",
        )

    return _row_to_product(match.iloc[0])
