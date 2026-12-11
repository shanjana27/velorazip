# Velora — API Architecture

## Service Communication

```
Browser (React/Vite :5173)
        │
        │  REST/JSON
        ▼
Backend API (Express :4000)
        │                    │
        │  REST/JSON          │  MongoDB
        ▼                    ▼
AI Service (FastAPI :8000)   MongoDB Atlas (database: velora)
```

All inter-service calls are HTTP REST/JSON. No message queue in Phase 1.

---

## Backend API — Express (Port 4000)

Base path: `/api/v1`

Backend `GET /health` returns the API and MongoDB Atlas connection status, including
the database name when connected. It responds with `503` unless `velora` is connected.

### Hamper Routes `/api/v1/hampers`

| Method | Path | Description |
|---|---|---|
| POST | `/recommend` | Submit gifting requirements → get AI recommendations |
| POST | `/optimise` | Optimise ranked products against budget |
| POST | `/` | Save a hamper (authenticated) |
| GET | `/` | List the authenticated user's saved hampers |
| GET | `/:id` | Retrieve an owned hamper (authenticated) |
| PUT | `/:id` | Update an owned hamper (authenticated) |
| DELETE | `/:id` | Delete an owned hamper (authenticated) |

### Authentication `/api/v1/auth`

| Method | Path | Description |
|---|---|---|
| POST | `/register` | Create a customer account and return a JWT |
| POST | `/login` | Authenticate and return a JWT |
| GET | `/me` | Get the authenticated user's profile |
| PATCH | `/me` | Update the authenticated user's name, company, phone, and address fields |

### Orders `/api/v1/orders` (authenticated)

| Method | Path | Description |
|---|---|---|
| POST | `/` | Customer order creation is disabled; orders require the authorized confirmation workflow |
| GET | `/` | List the authenticated user's orders |
| GET | `/:id` | Get an owned order and any available tracking history |

### Quotation Routes `/api/v1/quotations`

| Method | Path | Description |
|---|---|---|
| POST | `/` | Create an immutable price snapshot and PDF for an owned hamper (authenticated) |
| GET | `/` | List the authenticated customer's quotations |
| GET | `/:id/details` | Read an owned quotation snapshot |
| GET | `/:id` | Download an owned quotation PDF |

Quotation creation requires company/contact, billing/delivery, occasion, recipient-count,
and requested-delivery details. Unit prices and quantities are calculated by the backend
from the current catalogue and saved as a snapshot. Packaging, customisation, delivery,
bulk discounts, and GST are explicitly pending confirmation and excluded from the known
product estimate until configured and verified.

### Enquiry Routes `/api/v1/enquiries` (authenticated)

| Method | Path | Description |
|---|---|---|
| POST | `/` | Submit an enquiry for an owned quotation; repeated requests return the existing enquiry |
| GET | `/` | List the authenticated customer's enquiries |
| GET | `/:id` | Read an owned enquiry |

Enquiries begin as `pending_review`. A unique user/quotation index prevents duplicate
enquiries. Customers cannot edit quotation figures or enquiry status.

### Catalogue Routes `/api/v1/catalogue`

| Method | Path | Description |
|---|---|---|
| GET | `/` | List all products (with optional filters) |
| GET | `/:productId` | Get single product details |

### Feedback Routes `/api/v1/feedback`

| Method | Path | Description |
|---|---|---|
| POST | `/` | Submit authenticated customer feedback |
| GET | `/` | List the authenticated customer's feedback |
| GET | `/:id` | Read an owned feedback record |

Customer profile updates are allowlisted and owner-scoped. Role, email, password, and customer
identifiers cannot be changed through `PATCH /auth/me`. Feedback and order lookups use the
authenticated user ID; customer-submitted feedback is retained alongside legacy feedback records.
Order tracking only returns fields stored on a real order. No customer-facing order-creation or
tracking update workflow is exposed; an authorized order-management process must confirm orders
and provide status updates.

---

## AI Service API — FastAPI (Port 8000)

### POST `/recommend`

Accepts a gifting request and returns ranked product recommendations.

**Request body:**
```json
{
  "occasion": "Employee Appreciation",
  "recipient_type": "Employee",
  "recipient_count": 50,
  "budget_per_person_inr": 1000,
  "sustainability_priority": 3,
  "preferred_categories": ["Desk Accessories", "Drinkware"],
  "preferred_materials": ["Coconut shell"]
}
```

**Response:**
```json
{
  "recommendations": [
    {
      "product_id": "KOT010",
      "product_name": "Natural Coconut Shell Pen Stand",
      "category": "Desk Accessories",
      "listed_sale_price_inr": 549,
      "relevance_score": 0.94,
      "relevance_label": 1,
      "price_note": "Listed retail price — confirm bulk/corporate pricing with Kottravai",
      "image_path": "product_images/KOT010.jpg"
    }
  ],
  "model_name": "Velora Random Forest Product Relevance Classifier",
  "label_note": "Trained on rule-assisted synthetic labels; not real customer preference data.",
  "total_candidates_scored": 30
}
```

### POST `/optimise-hamper`

Given a list of recommended products and a budget, returns an optimised hamper selection.

**Request body:**
```json
{
  "product_ids": ["KOT010", "KOT006", "KOT012"],
  "budget_per_person_inr": 1000,
  "recipient_count": 50,
  "max_items_per_hamper": 5
}
```

**Response:**
```json
{
  "selected_products": ["KOT010", "KOT006"],
  "total_price_per_hamper_inr": 948,
  "total_order_price_inr": 47400,
  "within_budget": true,
  "price_note": "Based on listed retail prices — actual corporate pricing requires Kottravai confirmation"
}
```

### GET `/catalogue`

Returns the current MongoDB-backed snapshot pushed by the backend. The endpoint returns
`503` until a valid snapshot is synchronised and while that snapshot is stale.

### GET `/health`

Returns service health status and model load confirmation.

---

## MongoDB Collections

The backend connects only to MongoDB Atlas using `MONGODB_URI` and explicitly selects
the `velora` database. It creates/uses `users`, `hampers`, `quotations`, `enquiries`, `feedback`, `orders`,
`products`, `suppliers`, `supplier_pricing`, `commercial_pricing_rules`,
`inventory_adjustments`, `admin_notes`, and `audit_events`; all API documents include timestamps.
Hamper, quotation, enquiry, feedback, and order records reference their owning user; quotations and orders
also reference hampers. Quotation prices are calculated from backend catalogue data,
then persisted with their product and personalisation snapshots rather than recalculated
when the catalogue later changes.

### `hampers`

```json
{
  "_id": "ObjectId",
  "user_id": "ObjectId (ref users)",
  "name": "string",
  "occasion": "string",
  "recipient_type": "string",
  "recipient_count": "number",
  "budget_per_person_inr": "number",
  "sustainability_priority": "number",
  "packaging_cost_inr": "number",
  "customisation_cost_inr": "number",
  "gst_percent": "number",
  "preferred_categories": ["string"],
  "preferred_materials": ["string"],
  "selected_products": ["KOT001"],
  "product_quantities": [{ "product_id": "KOT001", "quantity_per_hamper": "number" }],
  "product_positions": [{ "product_id": "KOT001", "pos_x": "number", "pos_y": "number", "layer": "number" }],
  "personalisation": {
    "company_name": "string",
    "company_logo_data_url": "private PNG/JPEG data URL (max 512 KB)",
    "ribbon_enabled": "boolean",
    "ribbon_colour": "champagne | burgundy | blush | ivory",
    "ribbon_style": "classic | double | minimal",
    "gift_card_template": "ivory | champagne | burgundy",
    "gift_card_message": "string",
    "gift_card_font": "serif | sans | script",
    "gift_card_alignment": "left | center | right"
  },
  "packaging": "string",
  "ribbon_colour": "string",
  "gift_card_message": "string",
  "total_price_per_hamper_inr": "number",
  "status": "draft | confirmed | quoted",
  "created_at": "ISODate",
  "updated_at": "ISODate"
}
```

Hamper list, read, update, and delete operations require a valid JWT and scope database
queries to that token's user ID. Logo data is not served from public storage: the list
response includes only whether a logo exists, while an owned-hamper read returns the
private logo data for editing. Incoming logos must be PNG/JPEG data URLs, pass
signature/dimension checks, and be no larger than 512 KB.

### `quotations`

```json
{
  "_id": "ObjectId",
  "user_id": "ObjectId (ref users)",
  "hamper_id": "ObjectId (ref hampers)",
  "enquiry_id": "ObjectId (ref enquiries)",
  "quotation_reference": "unique string",
  "status": "draft | pending_review | under_review | sent | accepted | declined | expired",
  "hamper_name": "string",
  "occasion": "string",
  "recipient_type": "string",
  "recipient_count": "number",
  "budget_per_person_inr": "number",
  "company_details": {
    "legal_name": "string",
    "contact_person": "string",
    "email": "string",
    "phone": "string",
    "billing_address": "string",
    "delivery_address": "string",
    "gstin": "optional string",
    "occasion": "string",
    "required_delivery_date": "YYYY-MM-DD",
    "recipient_count": "number"
  },
  "products": [{
    "product_id": "string",
    "product_name": "string",
    "unit_price_inr": "number",
    "quantity_per_hamper": "number",
    "total_quantity": "number",
    "subtotal_per_hamper_inr": "number",
    "subtotal_inr": "number"
  }],
  "product_positions": [{ "product_id": "string", "pos_x": "number", "pos_y": "number", "layer": "number" }],
  "personalisation": "company branding, private logo data, ribbon, gift card snapshot",
  "pricing": {
    "price_basis": "catalogue_listed_prices_only",
    "product_subtotal_per_hamper_inr": "number",
    "product_subtotal_inr": "number",
    "packaging_charge_inr": "null until verified",
    "customisation_charge_inr": "null until verified",
    "delivery_charge_inr": "null until verified",
    "bulk_discount_inr": "null until configured",
    "gst_rate_percent": "null until verified",
    "gst_amount_inr": "null until verified",
    "estimated_total_inr": "known product subtotal only",
    "estimated_per_recipient_inr": "known product subtotal per recipient",
    "estimate_status": "pending_confirmation"
  },
  "final_terms": "optional immutable confirmed product, charge, discount, tax, and total snapshot",
  "final_pdf_path": "optional PDF generated from final_terms",
  "pdf_path": "string",
  "price_note": "string",
  "total_order_price_inr": "number",
  "generated_at": "ISODate",
  "created_at": "ISODate",
  "updated_at": "ISODate"
}
```

Quotation PDF files are generated from the persisted snapshot and served only through
the authenticated, owner-scoped download endpoint. Legacy quotation records without
snapshots remain readable/downloadable, but cannot be submitted as new enquiries.

### `enquiries`

```json
{
  "_id": "ObjectId",
  "user_id": "ObjectId (ref users)",
  "quotation_id": "ObjectId (ref quotations)",
  "hamper_id": "ObjectId (ref hampers)",
  "enquiry_reference": "unique string",
  "quotation_reference": "string",
  "status": "pending_review | in_review | awaiting_customer_info | responded | accepted | declined | closed",
  "public_response": "optional customer-visible response; private notes are stored separately",
  "submitted_at": "ISODate",
  "created_at": "ISODate",
  "updated_at": "ISODate"
}
```

### `feedback`

```json
{
  "_id": "ObjectId",
  "user_id": "ObjectId (ref users)",
  "hamper_id": "ObjectId (ref hampers)",
  "occasion": "string",
  "budget_per_person": "number",
  "recipient_count": "number",
  "selected_products": ["string"],
  "packaging": "string",
  "ribbon": "string",
  "gift_card": "boolean",
  "overall_rating": "number",
  "product_satisfaction": "number",
  "design_satisfaction": "number",
  "feedback_comments": "string",
  "submitted_at": "ISODate"
}
```

### `users` and `orders`

Users store normalized unique email addresses and bcrypt-hashed passwords (never
returned by API responses). Orders are created only by administrators from a customer-accepted
quotation with confirmed terms. Order records snapshot the confirmed product quantities,
prices, positions, personalisation and company details; status history and tracking data
are recorded only when an administrator supplies them.

---

## Stage 9 — Administrator API

Every `/api/v1/admin/*` endpoint requires a valid JWT and a database-backed `admin` role
check. The role claim in a JWT is not sufficient by itself. Public registration always
creates a customer. Provision administrators using the private backend CLI only:

```powershell
$env:ADMIN_NAME = "Administrator name"
$env:ADMIN_EMAIL = "administrator@example.com"
$env:ADMIN_PASSWORD = "a-private-password-of-at-least-12-characters"
npm run admin:create
```

The CLI refuses to promote an existing account. Do not put credentials in source control
or use a public admin-registration route.

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/overview` | Live MongoDB counts and recent business records |
| GET/PATCH | `/admin/profile` | Read or update the current administrator's profile |
| GET/POST | `/admin/products` | Search, list and create canonical MongoDB products |
| POST | `/admin/products/import-catalogue` | Validate and idempotently import the trusted CSV without overwriting Mongo records |
| GET/PATCH/DELETE | `/admin/products/:productId` | Read, update, deactivate, or safely delete a product |
| GET | `/admin/inventory` | Paginated product stock overview |
| PATCH | `/admin/products/:productId/inventory` | Record a verified opening quantity or adjustment and reason |
| GET | `/admin/inventory/adjustments` | Paginated inventory audit history |
| GET/POST/PATCH | `/admin/suppliers` | Manage supplier contacts |
| GET/POST | `/admin/supplier-pricing` | Store private supplier cost/MOQ records |
| GET/PUT | `/admin/pricing/rules`, `/admin/pricing/rules/:key` | Record confirmed or pending commercial charges/GST settings |
| GET | `/admin/customers` | Paginated customer directory (no passwords/roles) |
| GET | `/admin/customers/:id` | Admin-only customer profile and related saved business records |
| POST | `/admin/customers/:id/notes` | Store private customer notes |
| GET | `/admin/quotations` | Paginated estimate and final-quotation queue |
| GET | `/admin/quotations/:id` | Read quotation snapshot and internal notes |
| PATCH | `/admin/quotations/:id/status` | Mark an unfinalized quote under review, declined, or expired |
| POST | `/admin/quotations/:id/finalize` | Confirm all prices/charges/tax and generate a matching PDF |
| GET/PATCH | `/admin/enquiries`, `/admin/enquiries/:id` | Review enquiries and set customer-visible responses |
| GET/POST | `/admin/orders` | List orders; create an order from accepted final terms only |
| GET/PATCH | `/admin/orders/:id` | Read order snapshot and record valid status/tracking changes |
| GET/PATCH | `/admin/feedback`, `/admin/feedback/:id` | Review feedback and set a customer-visible response |
| POST | `/admin/notes/:entityType/:id` | Add an internal quotation, enquiry, order, or feedback note |
| GET | `/admin/audit` | Paginated administrator action history |

MongoDB `products` is the sole runtime catalogue. An administrator explicitly imports the
verified CSV with an insert-only operation; public catalogue/pricing requests return an
actionable `503` until MongoDB has active products. The backend pushes a validated snapshot
to AI at startup, after imports and product changes, and before recommendations and optimisation.
The AI service replaces the entire snapshot atomically, rejects stale snapshots, and does not
load the CSV at runtime. Customer-facing product
responses never include supplier costs, inventory audit records, admin IDs, or internal notes.

Inventory availability and low-stock thresholds begin as unknown (`null`). Admins must record
a verified count before adjustments are allowed. Product deletion is rejected when saved
hampers, quotations, orders, supplier terms, or inventory history reference that product;
deactivation is the safe alternative.

Final quotation terms are separate from the initial immutable estimate. The backend calculates
product totals from the quotation's saved quantities, then computes explicitly confirmed
charges, discount and GST. A missing charge cannot be treated as zero: an administrator must
provide a confirmed amount or explicitly mark it not applicable. Exclusive GST is added to the
confirmed subtotal; inclusive GST is extracted from the inclusive payable total; not-applicable
GST adds no tax. Re-issued final terms are rejected; a new estimate is required for revisions.
The customer must accept confirmed terms before an administrator can create a unique order.
The final PDF is generated from the same saved final-terms snapshot. Admin notes are stored
separately from customer-visible responses and are not included in customer API projections.

---

## Feature Engineering (AI Service)

The model requires these derived features to be computed before inference:

```python
price_to_budget_ratio = product_price_inr / budget_per_person_inr
category_match = 1 if product_category in preferred_categories else 0
material_match = 1 if product_material in preferred_materials else 0
within_budget = 1 if product_price_inr <= budget_per_person_inr else 0
```

These are computed per product in the recommendation service, not passed by the frontend.

---

## Environment Variables

### ai-service/.env
```
MODEL_PATH=../Velora_Project_Assets/Velora_Project_Assets/models/velora_recommendation_model.joblib
IMAGES_DIR=../Velora_Project_Assets/Velora_Project_Assets/product_images
AI_CATALOGUE_SYNC_TOKEN=
PORT=8000
```

### backend/.env
```
PORT=4000
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=1d
AI_SERVICE_URL=http://127.0.0.1:8000
AI_CATALOGUE_SYNC_TOKEN=
FRONTEND_URL=http://localhost:5173
```

`MONGODB_URI` must be a MongoDB Atlas `mongodb+srv://` URI with a `*.mongodb.net`
host. The backend always selects database `velora`; never use a local MongoDB URI.
Run `npm run test:atlas` from `backend/` after setting the developer-provided URI to
exercise a uniquely identified document in the `velora_atlas_connection_checks` collection.
Run `npm run test:hamper-persistence` with Atlas, active MongoDB products, and AI catalogue
synchronisation configured to
exercise real authenticated hamper CRUD and two-customer ownership using UUID-scoped
test accounts; the script removes only those test accounts and their hamper records.

### frontend/.env
```
VITE_API_BASE_URL=http://localhost:4000/api/v1
```
