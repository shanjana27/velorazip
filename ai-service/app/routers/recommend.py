import logging
from fastapi import APIRouter, HTTPException
from app.models.schemas import (
    RecommendRequest, RecommendResponse,
    OptimiseRequest, OptimiseResponse,
)
from app.services.recommender import run_recommendations
from app.services.optimiser import optimise_hamper
from app.services.catalogue_loader import CatalogueUnavailableError, get_catalogue

router = APIRouter(tags=["recommendations"])
logger = logging.getLogger(__name__)


@router.post(
    "/recommend",
    response_model=RecommendResponse,
    summary="Score all catalogue products for a gifting request",
    description=(
        "Runs the trained Random Forest classifier over the current synchronised product catalogue "
        "and returns them ranked by relevance score. "
        "Scores are model probabilities, not calibrated confidence levels. "
        "The model was trained on rule-assisted synthetic labels."
    ),
)
def recommend(req: RecommendRequest):
    try:
        recommendations, meta = run_recommendations(req)
    except (FileNotFoundError, CatalogueUnavailableError) as exc:
        logger.error("Recommendation model or synchronised catalogue is unavailable (%s).", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Recommendation service is not ready.")
    except Exception as exc:
        logger.error("Recommendation failed (%s).", type(exc).__name__)
        raise HTTPException(status_code=500, detail="Recommendation could not be completed.")

    return RecommendResponse(
        recommendations=recommendations,
        model_name=meta["model_name"],
        label_note=meta["label_note"],
        total_candidates_scored=len(recommendations),
        request_summary={
            "occasion": req.occasion,
            "recipient_type": req.recipient_type,
            "recipient_count": req.recipient_count,
            "budget_per_person_inr": req.budget_per_person_inr,
            "sustainability_priority": req.sustainability_priority,
            "preferred_categories": req.preferred_categories,
            "preferred_materials": req.preferred_materials,
        },
    )


@router.post(
    "/optimise-hamper",
    response_model=OptimiseResponse,
    summary="Select optimal product combinations within budget",
    description=(
        "Takes ranked recommendations from /recommend and returns up to 3 optimised "
        "hamper configurations. Accounts for packaging, customisation, and GST overhead "
        "when computing the available product budget. Uses scored combination search "
        "weighted by relevance, category diversity, and preference match."
    ),
)
def optimise(req: OptimiseRequest):
    if req.min_items > req.max_items:
        raise HTTPException(
            status_code=422,
            detail=f"min_items ({req.min_items}) must be <= max_items ({req.max_items})",
        )
    try:
        catalogue = get_catalogue()
        current_by_id = {str(row["product_id"]).upper(): row for _, row in catalogue.iterrows()}
        current_recommendations = []
        for recommendation in req.recommendations:
            row = current_by_id.get(recommendation.product_id.upper())
            if row is None:
                continue
            values = recommendation.model_dump()
            for field in (
                "product_name", "category", "listed_sale_price_inr", "listed_regular_price_inr",
                "material_as_listed", "product_type", "sustainability_evidence_note",
                "stock_quantity", "minimum_order_quantity", "custom_branding_available",
                "bulk_availability", "product_page_url", "image_filename", "image_url_path",
                "price_usage_note", "data_status",
            ):
                if field in row:
                    values[field] = row[field]
            values["within_budget"] = float(row["listed_sale_price_inr"]) <= req.budget_per_person_inr
            current_recommendations.append(type(recommendation).model_validate(values))
        result = optimise_hamper(req.model_copy(update={"recommendations": current_recommendations}))
    except CatalogueUnavailableError as exc:
        logger.error("Hamper optimisation catalogue is unavailable (%s).", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Synchronised catalogue is unavailable.")
    except Exception as exc:
        logger.error("Hamper optimisation failed (%s).", type(exc).__name__)
        raise HTTPException(status_code=500, detail="Hamper optimisation could not be completed.")

    return result
