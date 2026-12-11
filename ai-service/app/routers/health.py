import logging
import sklearn
from fastapi import APIRouter, HTTPException, Response
from app.services.model_loader import get_model_bundle
from app.services.catalogue_loader import catalogue_status

router = APIRouter(tags=["health"])
logger = logging.getLogger(__name__)


@router.get("/health", summary="Service health and model status")
def health(response: Response):
    try:
        bundle = get_model_bundle()
    except Exception as exc:
        logger.error("AI health check failed (%s).", type(exc).__name__)
        raise HTTPException(status_code=503, detail="AI model or catalogue is unavailable.")

    sync = catalogue_status()
    ready = sync["synchronisation_status"] == "synchronised"
    response.status_code = 200 if ready else 503
    return {
        "status": "ok" if ready else "unavailable",
        "model_name": bundle["model_name"],
        "sklearn_loaded": sklearn.__version__,
        "sklearn_required": "1.6.1",
        "sklearn_version_ok": sklearn.__version__ == "1.6.1",
        "catalogue_products": sync["product_count"],
        "catalogue_source": sync["source"],
        "catalogue_synchronisation_status": sync["synchronisation_status"],
        "catalogue_synchronised_at": sync["synchronised_at"],
        "label_note": bundle["label_note"],
        "model_metrics": bundle["metrics"],
    }
