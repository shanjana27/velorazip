"""
Velora AI Service — integration and unit tests.
All tests use the real model and catalogue unless explicitly noted.
"""
import pytest


# ══════════════════════════════════════════════════════════════════════════════
# 1. Model loading
# ══════════════════════════════════════════════════════════════════════════════

class TestModelLoading:
    def test_bundle_loads(self):
        from app.services.model_loader import get_model_bundle
        bundle = get_model_bundle()
        assert isinstance(bundle, dict)

    def test_bundle_has_required_keys(self):
        from app.services.model_loader import get_model_bundle
        bundle = get_model_bundle()
        for key in ("model", "feature_columns", "numeric_features", "categorical_features",
                    "model_name", "label_note", "metrics"):
            assert key in bundle, f"Missing key: {key}"

    def test_feature_columns_exact(self):
        from app.services.model_loader import get_model_bundle
        bundle = get_model_bundle()
        expected = [
            "budget_per_person_inr", "recipient_count", "sustainability_priority_1_to_5",
            "product_price_inr", "price_to_budget_ratio", "category_match",
            "material_match", "within_budget", "occasion", "recipient_type",
            "product_category", "product_material",
        ]
        assert bundle["feature_columns"] == expected

    def test_model_name(self):
        from app.services.model_loader import get_model_bundle
        bundle = get_model_bundle()
        assert "Velora" in bundle["model_name"]

    def test_model_is_pipeline(self):
        from app.services.model_loader import get_model_bundle
        from sklearn.pipeline import Pipeline
        bundle = get_model_bundle()
        assert isinstance(bundle["model"], Pipeline)

    def test_lru_cache_returns_same_object(self):
        from app.services.model_loader import get_model_bundle
        assert get_model_bundle() is get_model_bundle()


# ══════════════════════════════════════════════════════════════════════════════
# 2. Catalogue loading
# ══════════════════════════════════════════════════════════════════════════════

class TestCatalogueLoading:
    def test_catalogue_loads(self, client):
        from app.services.catalogue_loader import get_catalogue
        df = get_catalogue()
        assert df is not None

    def test_catalogue_has_30_products(self, client):
        from app.services.catalogue_loader import get_catalogue
        df = get_catalogue()
        assert len(df) == 30

    def test_product_ids_range(self, client):
        from app.services.catalogue_loader import get_catalogue
        df = get_catalogue()
        ids = set(df["product_id"].tolist())
        for i in range(1, 31):
            assert f"KOT{i:03d}" in ids, f"Missing KOT{i:03d}"

    def test_prices_are_numeric(self, client):
        from app.services.catalogue_loader import get_catalogue
        import pandas as pd
        df = get_catalogue()
        assert pd.api.types.is_numeric_dtype(df["listed_sale_price_inr"])

    def test_image_filename_column_exists(self, client):
        from app.services.catalogue_loader import get_catalogue
        df = get_catalogue()
        assert "image_filename" in df.columns
        assert df["image_filename"].str.match(r"KOT\d{3}\.jpg").all()

    def test_image_url_path_column_exists(self, client):
        from app.services.catalogue_loader import get_catalogue
        df = get_catalogue()
        assert "image_url_path" in df.columns
        assert df["image_url_path"].str.startswith("images/").all()


# ══════════════════════════════════════════════════════════════════════════════
# 3. Health endpoint
# ══════════════════════════════════════════════════════════════════════════════

class TestHealthEndpoint:
    def test_health_returns_200(self, client):
        r = client.get("/health")
        assert r.status_code == 200

    def test_health_status_ok(self, client):
        r = client.get("/health")
        assert r.json()["status"] == "ok"

    def test_health_sklearn_version(self, client):
        r = client.get("/health")
        data = r.json()
        assert data["sklearn_version_ok"] is True
        assert data["sklearn_loaded"] == "1.6.1"

    def test_health_catalogue_count(self, client):
        r = client.get("/health")
        assert r.json()["catalogue_products"] == 30

    def test_health_reports_synchronised_mongodb_source(self, client):
        response = client.get("/health")
        assert response.json()["catalogue_source"] == "mongodb_snapshot"
        assert response.json()["catalogue_synchronisation_status"] == "synchronised"

    def test_health_does_not_expose_model_paths(self, client, monkeypatch, caplog):
        from app.routers import health

        def fail_to_load():
            raise FileNotFoundError("missing model at C:/private/model.joblib")

        monkeypatch.setattr(health, "get_model_bundle", fail_to_load)
        response = client.get("/health")
        assert response.status_code == 503
        assert "C:/private" not in response.text
        assert "C:/private" not in caplog.text


# ══════════════════════════════════════════════════════════════════════════════
# 4. Catalogue endpoint — list all
# ══════════════════════════════════════════════════════════════════════════════

class TestCatalogueEndpoint:
    def test_catalogue_returns_200(self, client):
        r = client.get("/catalogue")
        assert r.status_code == 200

    def test_catalogue_returns_30_products(self, client):
        r = client.get("/catalogue")
        data = r.json()
        assert data["total"] == 30
        assert len(data["products"]) == 30

    def test_catalogue_product_has_required_fields(self, client):
        r = client.get("/catalogue")
        product = r.json()["products"][0]
        for field in ("product_id", "product_name", "category", "listed_sale_price_inr",
                      "material_as_listed", "image_filename", "image_url_path",
                      "price_usage_note", "data_status"):
            assert field in product, f"Missing field: {field}"

    def test_catalogue_no_filters_returns_empty_filters_dict(self, client):
        r = client.get("/catalogue")
        assert r.json()["filters_applied"] == {}


# ══════════════════════════════════════════════════════════════════════════════
# 5. Product ID lookup
# ══════════════════════════════════════════════════════════════════════════════

class TestProductLookup:
    def test_known_product_returns_200(self, client):
        r = client.get("/catalogue/KOT001")
        assert r.status_code == 200

    def test_known_product_correct_id(self, client):
        r = client.get("/catalogue/KOT010")
        assert r.json()["product_id"] == "KOT010"

    def test_case_insensitive_lookup(self, client):
        r = client.get("/catalogue/kot001")
        assert r.status_code == 200
        assert r.json()["product_id"] == "KOT001"

    def test_unknown_product_returns_404(self, client):
        r = client.get("/catalogue/KOT999")
        assert r.status_code == 404

    def test_all_30_products_individually_accessible(self, client):
        for i in range(1, 31):
            r = client.get(f"/catalogue/KOT{i:03d}")
            assert r.status_code == 200, f"KOT{i:03d} returned {r.status_code}"


# ══════════════════════════════════════════════════════════════════════════════
# 6. Recommendation endpoint
# ══════════════════════════════════════════════════════════════════════════════

class TestRecommendEndpoint:
    def test_recommend_returns_200(self, client, recommend_payload):
        r = client.post("/recommend", json=recommend_payload)
        assert r.status_code == 200

    def test_recommend_returns_30_results(self, client, recommend_payload):
        r = client.post("/recommend", json=recommend_payload)
        data = r.json()
        assert data["total_candidates_scored"] == 30
        assert len(data["recommendations"]) == 30

    def test_recommend_sorted_by_relevance_desc(self, client, recommend_payload):
        r = client.post("/recommend", json=recommend_payload)
        scores = [p["relevance_score"] for p in r.json()["recommendations"]]
        assert scores == sorted(scores, reverse=True)

    def test_recommend_scores_between_0_and_1(self, client, recommend_payload):
        r = client.post("/recommend", json=recommend_payload)
        for p in r.json()["recommendations"]:
            assert 0.0 <= p["relevance_score"] <= 1.0

    def test_recommend_labels_are_0_or_1(self, client, recommend_payload):
        r = client.post("/recommend", json=recommend_payload)
        for p in r.json()["recommendations"]:
            assert p["relevance_label"] in (0, 1)

    def test_recommend_includes_model_metadata(self, client, recommend_payload):
        r = client.post("/recommend", json=recommend_payload)
        data = r.json()
        assert "model_name" in data
        assert "label_note" in data
        assert "Velora" in data["model_name"]

    def test_recommend_includes_price_usage_note(self, client, recommend_payload):
        r = client.post("/recommend", json=recommend_payload)
        for p in r.json()["recommendations"]:
            assert len(p["price_usage_note"]) > 0

    def test_recommend_within_budget_flag(self, client):
        payload = {
            "occasion": "Festival gifting",
            "recipient_type": "Employees",
            "recipient_count": 10,
            "budget_per_person_inr": 400,
            "sustainability_priority": 3,
            "preferred_categories": [],
            "preferred_materials": [],
        }
        r = client.post("/recommend", json=payload)
        for p in r.json()["recommendations"]:
            expected = p["listed_sale_price_inr"] <= 400
            assert p["within_budget"] == expected

    def test_recommendation_error_does_not_expose_internal_paths(self, client, monkeypatch, caplog):
        from app.routers import recommend

        def fail_to_recommend(_request):
            raise RuntimeError("model path C:/private/model.joblib")

        monkeypatch.setattr(recommend, "run_recommendations", fail_to_recommend)
        response = client.post("/recommend", json={
            "occasion": "Employee recognition",
            "recipient_type": "Employees",
            "recipient_count": 5,
            "budget_per_person_inr": 1000,
        })
        assert response.status_code == 500
        assert "C:/private" not in response.text
        assert "C:/private" not in caplog.text


# ══════════════════════════════════════════════════════════════════════════════
# 7. Category and material filtering (catalogue)
# ══════════════════════════════════════════════════════════════════════════════

class TestCatalogueFiltering:
    def test_filter_by_category(self, client):
        r = client.get("/catalogue?category=Jewellery")
        data = r.json()
        assert data["total"] > 0
        for p in data["products"]:
            assert p["category"] == "Jewellery"

    def test_filter_by_category_case_insensitive(self, client):
        r = client.get("/catalogue?category=jewellery")
        assert r.json()["total"] > 0

    def test_filter_by_material(self, client):
        r = client.get("/catalogue?material=coconut+shell")
        data = r.json()
        assert data["total"] > 0
        for p in data["products"]:
            assert "coconut shell" in p["material_as_listed"].lower()

    def test_filter_by_min_price(self, client):
        r = client.get("/catalogue?min_price=500")
        for p in r.json()["products"]:
            assert p["listed_sale_price_inr"] >= 500

    def test_filter_by_max_price(self, client):
        r = client.get("/catalogue?max_price=500")
        for p in r.json()["products"]:
            assert p["listed_sale_price_inr"] <= 500

    def test_filter_combined(self, client):
        r = client.get("/catalogue?category=Drinkware&max_price=600")
        data = r.json()
        for p in data["products"]:
            assert p["category"] == "Drinkware"
            assert p["listed_sale_price_inr"] <= 600

    def test_filter_no_match_returns_empty(self, client):
        r = client.get("/catalogue?category=NonExistentCategory")
        assert r.json()["total"] == 0


# ══════════════════════════════════════════════════════════════════════════════
# 8. Budget filtering in recommendations
# ══════════════════════════════════════════════════════════════════════════════

class TestBudgetFiltering:
    def test_high_budget_scores_all_products(self, client):
        payload = {
            "occasion": "Year-end appreciation",
            "recipient_type": "Senior leaders",
            "recipient_count": 5,
            "budget_per_person_inr": 5000,
            "sustainability_priority": 3,
            "preferred_categories": [],
            "preferred_materials": [],
        }
        r = client.post("/recommend", json=payload)
        within = [p for p in r.json()["recommendations"] if p["within_budget"]]
        assert len(within) == 30  # all products under 5000

    def test_low_budget_marks_expensive_products_over_budget(self, client):
        payload = {
            "occasion": "Employee recognition",
            "recipient_type": "Employees",
            "recipient_count": 100,
            "budget_per_person_inr": 300,
            "sustainability_priority": 2,
            "preferred_categories": [],
            "preferred_materials": [],
        }
        r = client.post("/recommend", json=payload)
        for p in r.json()["recommendations"]:
            expected = p["listed_sale_price_inr"] <= 300
            assert p["within_budget"] == expected

    def test_scores_differ_between_different_budgets(self, client):
        base = {
            "occasion": "Employee recognition",
            "recipient_type": "Employees",
            "recipient_count": 50,
            "sustainability_priority": 3,
            "preferred_categories": [],
            "preferred_materials": [],
        }
        r1 = client.post("/recommend", json={**base, "budget_per_person_inr": 500})
        r2 = client.post("/recommend", json={**base, "budget_per_person_inr": 1500})
        scores1 = [p["relevance_score"] for p in r1.json()["recommendations"]]
        scores2 = [p["relevance_score"] for p in r2.json()["recommendations"]]
        # Scores should differ because within_budget and price_to_budget_ratio change
        assert scores1 != scores2


# ══════════════════════════════════════════════════════════════════════════════
# 9. Hamper optimisation
# ══════════════════════════════════════════════════════════════════════════════

class TestHamperOptimisation:
    def _get_recommendations(self, client, payload):
        r = client.post("/recommend", json=payload)
        assert r.status_code == 200
        return r.json()["recommendations"]

    def test_optimise_returns_200(self, client, recommend_payload):
        recs = self._get_recommendations(client, recommend_payload)
        opt_payload = {
            "recommendations": recs,
            "budget_per_person_inr": 1000,
            "recipient_count": 50,
            "min_items": 2,
            "max_items": 4,
            "packaging_cost_inr": 75,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": ["Desk Accessories", "Drinkware"],
            "preferred_materials": ["Coconut shell"],
            "allow_over_budget": False,
        }
        r = client.post("/optimise-hamper", json=opt_payload)
        assert r.status_code == 200

    def test_optimise_returns_options(self, client, recommend_payload):
        recs = self._get_recommendations(client, recommend_payload)
        opt_payload = {
            "recommendations": recs,
            "budget_per_person_inr": 1000,
            "recipient_count": 50,
            "min_items": 1,
            "max_items": 3,
            "packaging_cost_inr": 0,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        }
        r = client.post("/optimise-hamper", json=opt_payload)
        data = r.json()
        assert len(data["hamper_options"]) >= 1

    def test_optimise_product_cost_within_product_budget(self, client, recommend_payload):
        recs = self._get_recommendations(client, recommend_payload)
        budget = 1000.0
        packaging = 75.0
        opt_payload = {
            "recommendations": recs,
            "budget_per_person_inr": budget,
            "recipient_count": 50,
            "min_items": 1,
            "max_items": 4,
            "packaging_cost_inr": packaging,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        }
        r = client.post("/optimise-hamper", json=opt_payload)
        data = r.json()
        product_budget = data["product_budget_per_person_inr"]
        for opt in data["hamper_options"]:
            assert opt["product_cost_per_hamper_inr"] <= product_budget + 0.01

    def test_optimise_total_order_cost_correct(self, client, recommend_payload):
        recs = self._get_recommendations(client, recommend_payload)
        opt_payload = {
            "recommendations": recs,
            "budget_per_person_inr": 1000,
            "recipient_count": 10,
            "min_items": 1,
            "max_items": 3,
            "packaging_cost_inr": 0,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        }
        r = client.post("/optimise-hamper", json=opt_payload)
        for opt in r.json()["hamper_options"]:
            expected = round(opt["total_cost_per_hamper_inr"] * 10, 2)
            assert abs(opt["total_order_cost_inr"] - expected) < 1.0

    def test_optimise_no_duplicate_products_in_option(self, client, recommend_payload):
        recs = self._get_recommendations(client, recommend_payload)
        opt_payload = {
            "recommendations": recs,
            "budget_per_person_inr": 1000,
            "recipient_count": 50,
            "min_items": 2,
            "max_items": 4,
            "packaging_cost_inr": 0,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        }
        r = client.post("/optimise-hamper", json=opt_payload)
        for opt in r.json()["hamper_options"]:
            ids = opt["selected_product_ids"]
            assert len(ids) == len(set(ids)), "Duplicate product IDs in hamper option"

    def test_optimise_overhead_deducted_from_product_budget(self, client, recommend_payload):
        recs = self._get_recommendations(client, recommend_payload)
        opt_payload = {
            "recommendations": recs,
            "budget_per_person_inr": 1000,
            "recipient_count": 10,
            "min_items": 1,
            "max_items": 3,
            "packaging_cost_inr": 100,
            "customisation_cost_inr": 50,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        }
        r = client.post("/optimise-hamper", json=opt_payload)
        data = r.json()
        assert data["overhead_per_hamper_inr"] == 150.0
        assert data["product_budget_per_person_inr"] == 850.0

    def test_optimise_includes_rationale(self, client, recommend_payload):
        recs = self._get_recommendations(client, recommend_payload)
        opt_payload = {
            "recommendations": recs,
            "budget_per_person_inr": 1000,
            "recipient_count": 50,
            "min_items": 1,
            "max_items": 3,
            "packaging_cost_inr": 0,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        }
        r = client.post("/optimise-hamper", json=opt_payload)
        for opt in r.json()["hamper_options"]:
            assert len(opt["selection_rationale"]) > 10

    def test_optimise_options_ranked(self, client, recommend_payload):
        recs = self._get_recommendations(client, recommend_payload)
        opt_payload = {
            "recommendations": recs,
            "budget_per_person_inr": 1000,
            "recipient_count": 50,
            "min_items": 1,
            "max_items": 3,
            "packaging_cost_inr": 0,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        }
        r = client.post("/optimise-hamper", json=opt_payload)
        ranks = [opt["option_rank"] for opt in r.json()["hamper_options"]]
        assert ranks == list(range(1, len(ranks) + 1))


# ══════════════════════════════════════════════════════════════════════════════
# 10. Invalid input handling
# ══════════════════════════════════════════════════════════════════════════════

class TestInvalidInputs:
    def test_recommend_missing_occasion(self, client):
        r = client.post("/recommend", json={
            "recipient_type": "Employees",
            "recipient_count": 10,
            "budget_per_person_inr": 500,
        })
        assert r.status_code == 422

    def test_recommend_zero_budget(self, client):
        r = client.post("/recommend", json={
            "occasion": "Festival gifting",
            "recipient_type": "Employees",
            "recipient_count": 10,
            "budget_per_person_inr": 0,
        })
        assert r.status_code == 422

    def test_recommend_negative_recipients(self, client):
        r = client.post("/recommend", json={
            "occasion": "Festival gifting",
            "recipient_type": "Employees",
            "recipient_count": -1,
            "budget_per_person_inr": 500,
        })
        assert r.status_code == 422

    def test_recommend_sustainability_out_of_range(self, client):
        r = client.post("/recommend", json={
            "occasion": "Festival gifting",
            "recipient_type": "Employees",
            "recipient_count": 10,
            "budget_per_person_inr": 500,
            "sustainability_priority": 6,
        })
        assert r.status_code == 422

    def test_optimise_min_greater_than_max(self, client, recommend_payload):
        r_rec = client.post("/recommend", json=recommend_payload)
        recs = r_rec.json()["recommendations"]
        r = client.post("/optimise-hamper", json={
            "recommendations": recs,
            "budget_per_person_inr": 1000,
            "recipient_count": 10,
            "min_items": 5,
            "max_items": 2,
            "packaging_cost_inr": 0,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        })
        assert r.status_code == 422

    def test_catalogue_invalid_product_id(self, client):
        r = client.get("/catalogue/INVALID")
        assert r.status_code == 404

    def test_recommend_empty_occasion_string(self, client):
        r = client.post("/recommend", json={
            "occasion": "",
            "recipient_type": "Employees",
            "recipient_count": 10,
            "budget_per_person_inr": 500,
        })
        assert r.status_code == 422


# ══════════════════════════════════════════════════════════════════════════════
# 11. No-valid-combination scenarios
# ══════════════════════════════════════════════════════════════════════════════

class TestNoValidCombination:
    def test_overhead_exceeds_budget(self, client, recommend_payload):
        recs = client.post("/recommend", json=recommend_payload).json()["recommendations"]
        r = client.post("/optimise-hamper", json={
            "recommendations": recs,
            "budget_per_person_inr": 100,
            "recipient_count": 10,
            "min_items": 1,
            "max_items": 3,
            "packaging_cost_inr": 200,  # overhead > budget
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        })
        data = r.json()
        assert r.status_code == 200
        assert len(data["hamper_options"]) == 0
        assert data["no_valid_combination_reason"] is not None

    def test_budget_too_low_for_any_product(self, client, recommend_payload):
        recs = client.post("/recommend", json=recommend_payload).json()["recommendations"]
        r = client.post("/optimise-hamper", json={
            "recommendations": recs,
            "budget_per_person_inr": 50,  # all products cost more than ₹50
            "recipient_count": 10,
            "min_items": 1,
            "max_items": 3,
            "packaging_cost_inr": 0,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        })
        data = r.json()
        assert r.status_code == 200
        assert len(data["hamper_options"]) == 0
        assert data["no_valid_combination_reason"] is not None

    def test_no_valid_combination_has_reason_string(self, client, recommend_payload):
        recs = client.post("/recommend", json=recommend_payload).json()["recommendations"]
        r = client.post("/optimise-hamper", json={
            "recommendations": recs,
            "budget_per_person_inr": 50,
            "recipient_count": 10,
            "min_items": 1,
            "max_items": 3,
            "packaging_cost_inr": 0,
            "customisation_cost_inr": 0,
            "gst_percent": 0,
            "preferred_categories": [],
            "preferred_materials": [],
            "allow_over_budget": False,
        })
        reason = r.json()["no_valid_combination_reason"]
        assert isinstance(reason, str) and len(reason) > 10


class TestMongoCatalogueSnapshot:
    def test_ai_uses_updated_mongodb_price_for_optimisation(self, client, recommend_payload):
        from app.services.catalogue_loader import get_catalogue

        headers = {"Authorization": "Bearer test-only-service-token"}
        baseline = get_catalogue().to_dict(orient="records")
        try:
            original_recommendations = client.post("/recommend", json=recommend_payload).json()["recommendations"]
            changed = [dict(product) for product in baseline]
            changed[0]["listed_sale_price_inr"] = 100
            changed[0]["category"] = "Verified test category"
            changed[0]["material_as_listed"] = "Verified test material"
            assert client.put("/internal/catalogue", json={"products": changed}, headers=headers).status_code == 200
            fresh_recommendations = client.post("/recommend", json=recommend_payload).json()["recommendations"]
            fresh_kot001 = next(item for item in fresh_recommendations if item["product_id"] == "KOT001")
            assert fresh_kot001["listed_sale_price_inr"] == 100
            assert fresh_kot001["category"] == "Verified test category"
            assert fresh_kot001["material_as_listed"] == "Verified test material"
            result = client.post("/optimise-hamper", json={
                "recommendations": original_recommendations,
                "budget_per_person_inr": 100,
                "recipient_count": 1,
                "min_items": 1,
                "max_items": 1,
                "preferred_categories": [],
                "preferred_materials": [],
            })
            assert result.status_code == 200
            selected = result.json()["hamper_options"][0]["selected_products"]
            assert selected[0]["product_id"] == "KOT001"
            assert selected[0]["listed_sale_price_inr"] == 100
            assert selected[0]["category"] == "Verified test category"
            assert selected[0]["material_as_listed"] == "Verified test material"
        finally:
            assert client.put("/internal/catalogue", json={"products": baseline}, headers=headers).status_code == 200

    def test_failed_validation_disables_stale_recommendations(self, client, recommend_payload):
        from app.services.catalogue_loader import get_catalogue

        headers = {"Authorization": "Bearer test-only-service-token"}
        baseline = get_catalogue().to_dict(orient="records")
        invalid = [dict(product) for product in baseline]
        invalid[0]["listed_sale_price_inr"] = -1
        try:
            assert client.put("/internal/catalogue", json={"products": invalid}, headers=headers).status_code == 422
            response = client.post("/recommend", json=recommend_payload)
            assert response.status_code == 503
        finally:
            assert client.put("/internal/catalogue", json={"products": baseline}, headers=headers).status_code == 200

    def test_snapshot_is_rejected_when_missing_or_stale(self, monkeypatch):
        from datetime import datetime, timezone
        from app.services import catalogue_loader

        original = catalogue_loader._synchronised_at
        try:
            monkeypatch.setattr(catalogue_loader, "_synchronised_at", datetime(2000, 1, 1, tzinfo=timezone.utc))
            with pytest.raises(RuntimeError, match="stale"):
                catalogue_loader.get_catalogue()
        finally:
            monkeypatch.setattr(catalogue_loader, "_synchronised_at", original)

    def test_ai_restart_can_receive_a_fresh_snapshot(self, client, monkeypatch):
        from app.services import catalogue_loader

        headers = {"Authorization": "Bearer test-only-service-token"}
        products = catalogue_loader.get_catalogue().to_dict(orient="records")
        monkeypatch.setattr(catalogue_loader, "_catalogue", None)
        monkeypatch.setattr(catalogue_loader, "_synchronised_at", None)
        assert client.get("/catalogue").status_code == 503
        response = client.put("/internal/catalogue", json={"products": products}, headers=headers)
        assert response.status_code == 200
        assert client.get("/catalogue").status_code == 200

    def test_internal_catalogue_rejects_unauthorised_and_normalizes_none_fields(self, client):
        from app.services.catalogue_loader import get_catalogue

        assert client.put("/internal/catalogue", json={"products": []}).status_code == 401
        assert client.put(
            "/internal/catalogue",
            json={"products": []},
            headers={"Authorization": "Bearer wrong-token"},
        ).status_code == 401

        headers = {"Authorization": "Bearer test-only-service-token"}
        baseline = get_catalogue().to_dict(orient="records")
        patched = [dict(product) for product in baseline]
        patched[0]["tags"] = None
        patched[0]["product_page_url"] = None
        try:
            res = client.put("/internal/catalogue", json={"products": patched}, headers=headers)
            assert res.status_code == 200
            item = client.get("/catalogue/KOT001").json()
            assert item["tags"] == ""
            assert item["product_page_url"] == ""
        finally:
            assert client.put("/internal/catalogue", json={"products": baseline}, headers=headers).status_code == 200
