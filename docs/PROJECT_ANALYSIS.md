# Velora — Existing Project Analysis

## 1. Directory Structure (Pre-Development)

```
Velora/
├── ai-service/          (empty)
├── backend/             (empty)
├── frontend/            (empty)
└── Velora_Project_Assets/Velora_Project_Assets/
    ├── catalogue/       Velora_Final_Product_Catalogue.csv
    ├── feedback/        Velora_Customer_Feedback.csv
    ├── models/          velora_recommendation_model.joblib
    ├── product_images/  KOT001.jpg … KOT030.jpg  (30 images)
    └── quotations/      (empty — intended output directory)
```

---

## 2. Product Catalogue Analysis

**File:** `Velora_Final_Product_Catalogue.csv`  
**Rows:** 30 products (KOT001–KOT030)  
**Supplier:** Kottravai (via brownliving.in)

### Columns

| Column | Notes |
|---|---|
| product_id | KOT001–KOT030 — stable identifiers |
| product_name | Full product title |
| category | 10 distinct categories (see below) |
| listed_sale_price_inr | Retail sale price — NOT confirmed bulk/corporate price |
| listed_regular_price_inr | Retail regular price |
| material_as_listed | Material from listing title; many are "Needs verification" |
| product_type | Functional type (bowl, necklace, pen stand, etc.) |
| tags | Semicolon-separated tags |
| sustainability_evidence_note | Evidence quality note — many unverified |
| stock_quantity | "Needs verification" for all 30 products |
| minimum_order_quantity | "Needs verification" for all 30 products |
| currency | INR |
| supplier_brand | Kottravai |
| product_image_url | CDN URL (only 2 of 30 populated) |
| product_page_url | brownliving.in collection page |
| source_url | Same as product_page_url |
| price_checked_date | 2026-12-09 |
| data_status | public_listing_snapshot |
| price_usage_note | "Listed retail price; confirm current corporate/bulk price with Kottravai before quoting." |
| custom_branding_available | "Needs verification" for all |
| bulk_availability | "Needs verification" for all |
| stock_status | "Not captured" for all |
| occasion_tags | Candidate use tags — require validation |
| local_image_path | velora_product_images/Final/KOTxxx.jpg |
| image_available | True for all 30 |

### Product Categories

- Bath & Personal Care
- Candles & Fragrance
- Desk Accessories
- Desk & Bath Accessories
- Drinkware
- Garden & Outdoor Décor
- Home Décor
- Home & Desk Décor
- Jewellery
- Kitchen & Serveware
- Planters & Gardening
- Pooja & Décor
- Pooja & Wellness

### Price Range

- Minimum: ₹239 (KOT014 — Aroma Candle)
- Maximum: ₹1,400 (KOT005 — Wind Chimes)
- Median: ~₹650

### Critical Data Warnings

- All prices are **listed retail prices** — corporate/bulk pricing requires direct Kottravai confirmation
- Stock quantities are **unverified** — do not present as live inventory
- Sustainability claims are **partially evidenced** — only material names in product titles are confirmed
- Custom branding availability is **unverified** for all products
- `data_status: public_listing_snapshot` — snapshot only, not a live feed

---

## 3. AI Model Analysis

**File:** `velora_recommendation_model.joblib`  
**Model name:** "Velora Random Forest Product Relevance Classifier"  
**Type:** `dict` bundle containing a scikit-learn Pipeline

### Bundle Keys

| Key | Type | Description |
|---|---|---|
| model | sklearn.pipeline.Pipeline | Full preprocessing + classifier pipeline |
| feature_columns | list[str] | 12 input features (exact order required) |
| numeric_features | list[str] | 8 numeric features |
| categorical_features | list[str] | 4 categorical features |
| model_name | str | Human-readable name |
| label_note | str | Training data provenance warning |
| metrics | dict | Evaluation metrics |

### Pipeline Architecture

```
Pipeline
├── preprocessor (ColumnTransformer)
│   ├── numeric (SimpleImputer[median] → StandardScaler)
│   │   └── columns: [budget_per_person_inr, recipient_count,
│   │                  sustainability_priority_1_to_5, product_price_inr,
│   │                  price_to_budget_ratio, category_match,
│   │                  material_match, within_budget]
│   └── categorical (SimpleImputer[most_frequent] → OneHotEncoder[handle_unknown=ignore])
│       └── columns: [occasion, recipient_type, product_category, product_material]
└── classifier (RandomForestClassifier)
    ├── n_estimators=400
    ├── max_depth=8
    ├── class_weight='balanced'
    ├── min_samples_leaf=2
    ├── min_samples_split=4
    └── random_state=42
```

### Required Input Features (exact names, exact order)

**Numeric (float/int):**
1. `budget_per_person_inr` — user's budget per recipient in INR
2. `recipient_count` — number of recipients
3. `sustainability_priority_1_to_5` — user's sustainability preference (1–5 scale)
4. `product_price_inr` — price of the candidate product
5. `price_to_budget_ratio` — `product_price_inr / budget_per_person_inr`
6. `category_match` — 1 if product category matches user preference, else 0
7. `material_match` — 1 if product material matches user preference, else 0
8. `within_budget` — 1 if `product_price_inr <= budget_per_person_inr`, else 0

**Categorical (string):**
9. `occasion` — e.g. "Employee Appreciation", "Festive Gifting", "Client Gifting"
10. `recipient_type` — e.g. "Employee", "Client", "Executive"
11. `product_category` — from catalogue `category` column
12. `product_material` — from catalogue `material_as_listed` column

### Model Metrics

| Metric | Value |
|---|---|
| Accuracy | 94.67% |
| F1 Score | 94.74% |
| Precision | 94.74% |
| Recall | 94.74% |
| Test rows | 150 |
| Train rows | 450 |

### Critical Warning

`label_note: "Trained on rule-assisted synthetic labels; not real customer preference data."`

The model output is a relevance score, not a guarantee of customer preference. Recommendations must be presented as AI-assisted suggestions.

---

## 4. Customer Feedback Analysis

**File:** `Velora_Customer_Feedback.csv`  
**Rows:** 1 (single example record)

### Columns

`feedback_id, customer_id, occasion, budget_per_person, recipient_count, selected_products, packaging, ribbon, gift_card, overall_rating, product_satisfaction, design_satisfaction, feedback_comments`

### Notes

- Only 1 feedback record exists — insufficient for analytics
- Schema is well-defined and ready for production data collection
- Ratings are 1–5 scale

---

## 5. Product Images

- 30 images present: KOT001.jpg through KOT030.jpg
- Location: `Velora_Project_Assets/Velora_Project_Assets/product_images/`
- Catalogue references: `velora_product_images/Final/KOTxxx.jpg` (path mismatch — requires path mapping in AI service)
- All 30 images confirmed present (`image_available: True` in catalogue)

---

## 6. Python Environment

**Python version:** 3.13.3  
**Key packages already installed:**

| Package | Version | Role |
|---|---|---|
| scikit-learn | 1.6.1 | Model inference (pinned — must not upgrade) |
| fastapi | 0.115.5 | AI service framework |
| uvicorn | 0.32.1 | ASGI server |
| pandas | 3.0.2 | Catalogue data processing |
| numpy | 2.4.2 | Numeric operations |
| joblib | 1.5.3 | Model loading |
| pydantic | 2.10.3 | Request/response validation |
| pymongo | 4.9.2 | MongoDB driver |
| motor | 3.6.0 | Async MongoDB driver |
| reportlab | 4.4.1 | PDF quotation generation |
| python-dotenv | 1.0.1 | Environment config |
| pillow | 11.2.1 | Image handling |

---

## 7. Node.js Environment

**Node version:** 24.11.1  
**npm version:** 11.6.2  
No `package.json` exists yet in backend or frontend.

---

## 8. Missing Requirements

### Data Gaps (cannot be resolved without supplier contact)
- Confirmed corporate/bulk pricing from Kottravai
- Actual stock quantities and MOQ
- Custom branding availability and lead times
- Verified sustainability certifications
- Packaging options and costs

### Technical Gaps
- No `.env` files (need to be created per service)
- No MongoDB connection (needs local or Atlas instance)
- No `package.json` in backend or frontend
- No `requirements.txt` in ai-service
- No `vite.config.ts` or `tsconfig.json` in frontend
- Quotations folder is empty — no PDF template exists yet
- Image path mismatch between catalogue (`velora_product_images/Final/`) and actual location (`product_images/`)

---

## 9. Image Path Resolution

Catalogue `local_image_path` value: `velora_product_images/Final/KOT001.jpg`  
Actual file location: `Velora_Project_Assets/Velora_Project_Assets/product_images/KOT001.jpg`

The AI service must map catalogue paths to actual filesystem paths. A path resolver utility is required.
