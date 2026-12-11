import hmac
import json
import logging
import os

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, ValidationError

from app.services.catalogue_loader import record_sync_failure, replace_catalogue_snapshot

router = APIRouter(prefix="/internal", tags=["internal"])
logger = logging.getLogger(__name__)


class CatalogueSnapshot(BaseModel):
    products: list[dict]


@router.put("/catalogue", summary="Replace the MongoDB catalogue snapshot")
async def synchronise_catalogue(
    request: Request,
    authorization: str | None = Header(default=None),
):
    expected = os.getenv("AI_CATALOGUE_SYNC_TOKEN", "").strip()
    if not expected:
        logger.error("Catalogue sync rejected: AI_CATALOGUE_SYNC_TOKEN is not configured.")
        raise HTTPException(status_code=503, detail="Catalogue synchronisation is not configured.")
    supplied = authorization[7:].strip() if authorization and authorization.startswith("Bearer ") else ""
    if not supplied or not hmac.compare_digest(supplied, expected):
        logger.warning("Catalogue sync rejected: unauthorised request.")
        raise HTTPException(status_code=401, detail="Unauthorised service request.")
    try:
        snapshot = CatalogueSnapshot.model_validate(await request.json())
    except (ValidationError, json.JSONDecodeError):
        record_sync_failure()
        logger.warning("Catalogue sync failed: invalid snapshot payload schema or JSON.")
        raise HTTPException(status_code=422, detail="Catalogue snapshot payload is invalid.") from None
    try:
        count = replace_catalogue_snapshot(snapshot.products)
    except (TypeError, ValueError) as exc:
        record_sync_failure()
        logger.warning("Catalogue sync failed validation: %s", exc)
        raise HTTPException(status_code=422, detail=str(exc)) from None
    logger.info("Catalogue snapshot synchronised (%d products).", count)
    return {"source": "mongodb_snapshot", "product_count": count, "synchronisation_status": "synchronised"}
