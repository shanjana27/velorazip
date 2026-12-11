"""
Loads the Velora Random Forest model bundle once at startup.
scikit-learn MUST remain at 1.6.1 — the model fails to load on 1.8.0.
"""
import os
import joblib
import sklearn
from functools import lru_cache
from pathlib import Path
from dotenv import load_dotenv

_AI_SERVICE_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(_AI_SERVICE_ROOT / ".env")

REQUIRED_SKLEARN = "1.6.1"
REQUIRED_KEYS = {"model", "feature_columns", "numeric_features", "categorical_features", "model_name", "label_note"}

_raw_model_path = Path(
    os.getenv(
        "MODEL_PATH",
        "../Velora_Project_Assets/Velora_Project_Assets/models/velora_recommendation_model.joblib",
    )
)
MODEL_PATH = _raw_model_path if _raw_model_path.is_absolute() else (_AI_SERVICE_ROOT / _raw_model_path).resolve()


@lru_cache(maxsize=1)
def get_model_bundle() -> dict:
    if sklearn.__version__ != REQUIRED_SKLEARN:
        raise RuntimeError(
            f"scikit-learn {sklearn.__version__} loaded but model requires {REQUIRED_SKLEARN}. "
            "Run: pip install scikit-learn==1.6.1"
        )
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Model file not found: {MODEL_PATH.resolve()}")

    bundle = joblib.load(MODEL_PATH)

    if not isinstance(bundle, dict):
        raise ValueError(f"Model bundle must be a dict, got {type(bundle)}")

    missing = REQUIRED_KEYS - bundle.keys()
    if missing:
        raise ValueError(f"Model bundle missing required keys: {missing}")

    expected_features = [
        "budget_per_person_inr", "recipient_count", "sustainability_priority_1_to_5",
        "product_price_inr", "price_to_budget_ratio", "category_match",
        "material_match", "within_budget", "occasion", "recipient_type",
        "product_category", "product_material",
    ]
    if bundle["feature_columns"] != expected_features:
        raise ValueError(
            f"Feature columns mismatch.\nExpected: {expected_features}\nGot: {bundle['feature_columns']}"
        )

    return bundle
