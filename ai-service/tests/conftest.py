"""
Shared pytest fixtures.
Uses the real model and catalogue — no mocks in integration tests.
"""
import sys
import os
import pytest
from fastapi.testclient import TestClient

# Ensure imports resolve from ai-service root
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

# Point env vars to actual assets before any app import
os.environ["MODEL_PATH"] = (
    "../Velora_Project_Assets/Velora_Project_Assets/models/velora_recommendation_model.joblib"
)
os.environ["IMAGES_DIR"] = (
    "../Velora_Project_Assets/Velora_Project_Assets/product_images"
)


@pytest.fixture(scope="session")
def client():
    # Unit/integration fixture imports only the trusted baseline test fixture.
    from app.services.model_loader import get_model_bundle
    from app.services.catalogue_loader import replace_catalogue_snapshot
    import pandas as pd

    get_model_bundle.cache_clear()
    os.environ["AI_CATALOGUE_SYNC_TOKEN"] = "test-only-service-token"
    csv_path = os.path.join(os.path.dirname(__file__), "../../Velora_Project_Assets/Velora_Project_Assets/catalogue/Velora_Final_Product_Catalogue.csv")
    rows = pd.read_csv(csv_path).fillna("").to_dict(orient="records")
    for product in rows:
        product["image_filename"] = f'{product["product_id"]}.jpg'
        product["image_url_path"] = f'images/{product["product_id"]}.jpg'
    replace_catalogue_snapshot(rows)

    from app.main import app
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def recommend_payload():
    return {
        "occasion": "Employee recognition",
        "recipient_type": "Employees",
        "recipient_count": 50,
        "budget_per_person_inr": 1000,
        "sustainability_priority": 4,
        "preferred_categories": ["Desk Accessories", "Drinkware"],
        "preferred_materials": ["Coconut shell"],
    }
