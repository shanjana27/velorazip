"""Runtime product catalogue supplied by the MongoDB-backed backend."""
from datetime import datetime, timezone
import os
from pathlib import Path
from threading import RLock

import pandas as pd

_lock = RLock()
_catalogue: pd.DataFrame | None = None
_synchronised_at: datetime | None = None
_last_error: str | None = None
MAX_SNAPSHOT_AGE_SECONDS = 300
_AI_SERVICE_ROOT = Path(__file__).resolve().parents[2]
_raw_images_dir = Path(os.getenv("IMAGES_DIR", "../Velora_Project_Assets/Velora_Project_Assets/product_images"))
IMAGES_DIR = _raw_images_dir if _raw_images_dir.is_absolute() else (_AI_SERVICE_ROOT / _raw_images_dir).resolve()


class CatalogueUnavailableError(RuntimeError):
    pass

REQUIRED_FIELDS = {
    "product_id", "product_name", "category", "listed_sale_price_inr",
    "listed_regular_price_inr", "material_as_listed", "product_type",
}
STRING_FIELDS = REQUIRED_FIELDS - {"listed_sale_price_inr", "listed_regular_price_inr"}


def get_images_dir() -> Path:
    return IMAGES_DIR


def validate_catalogue_snapshot(products: list[dict]) -> pd.DataFrame:
    if not isinstance(products, list) or not products:
        raise ValueError("Catalogue snapshot must contain at least one product.")
    seen: set[str] = set()
    records = []
    for index, raw in enumerate(products):
        if not isinstance(raw, dict):
            raise ValueError(f"Product record {index + 1} must be an object.")
        item = dict(raw)
        missing = REQUIRED_FIELDS - item.keys()
        if missing:
            raise ValueError(f"Product record {index + 1} is missing required fields.")
        product_id = str(item["product_id"]).strip().upper()
        if not __import__("re").fullmatch(r"KOT\d{3}", product_id):
            raise ValueError(f"Product record {index + 1} has an invalid product ID.")
        if product_id in seen:
            raise ValueError(f"Duplicate product ID in catalogue snapshot: {product_id}.")
        seen.add(product_id)
        item["product_id"] = product_id
        for field in STRING_FIELDS:
            if not isinstance(item[field], str) or not item[field].strip():
                raise ValueError(f"Product {product_id} has an invalid {field}.")
        for field in ("listed_sale_price_inr", "listed_regular_price_inr"):
            try:
                price = float(item[field])
            except (TypeError, ValueError):
                raise ValueError(f"Product {product_id} has an invalid {field}.") from None
            if not pd.notna(price) or price < 0 or price == float("inf"):
                raise ValueError(f"Product {product_id} has an invalid {field}.")
            item[field] = price
        for field in ("tags", "sustainability_evidence_note", "stock_quantity",
                      "minimum_order_quantity", "custom_branding_available", "bulk_availability",
                      "stock_status", "occasion_tags", "product_page_url", "image_filename", "image_url_path",
                      "price_usage_note"):
            if item.get(field) is None:
                item[field] = ""
        if not item.get("data_status"):
            item["data_status"] = "pending_confirmation"
        records.append(item)
    return pd.DataFrame.from_records(records)


def replace_catalogue_snapshot(products: list[dict]) -> int:
    """Validate the whole payload before atomically swapping the active snapshot."""
    global _catalogue, _synchronised_at, _last_error
    candidate = validate_catalogue_snapshot(products)
    with _lock:
        _catalogue = candidate
        _synchronised_at = datetime.now(timezone.utc)
        _last_error = None
    return len(candidate)


def record_sync_failure() -> None:
    global _last_error
    with _lock:
        _last_error = "Catalogue synchronisation failed."


def get_catalogue() -> pd.DataFrame:
    with _lock:
        if _catalogue is None:
            raise CatalogueUnavailableError("MongoDB catalogue snapshot has not been synchronised.")
        if _synchronised_at is None or (datetime.now(timezone.utc) - _synchronised_at).total_seconds() > MAX_SNAPSHOT_AGE_SECONDS:
            raise CatalogueUnavailableError("MongoDB catalogue snapshot is stale.")
        if _last_error:
            raise CatalogueUnavailableError(_last_error)
        return _catalogue.copy(deep=True)


def catalogue_status() -> dict:
    with _lock:
        stale = (_synchronised_at is None or
                 (datetime.now(timezone.utc) - _synchronised_at).total_seconds() > MAX_SNAPSHOT_AGE_SECONDS)
        return {
            "source": "mongodb_snapshot",
            "product_count": 0 if _catalogue is None else len(_catalogue),
            "synchronisation_status": "unavailable" if _catalogue is None else ("stale" if stale else ("failed" if _last_error else "synchronised")),
            "synchronised_at": _synchronised_at.isoformat() if _synchronised_at else None,
        }
