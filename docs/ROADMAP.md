# Velora — Development Roadmap

## Phase 1 — Foundation & AI Service

**Goal:** Working AI recommendation endpoint with real model and catalogue data.

- [x] Inspect existing project assets
- [x] Analyse model bundle and feature requirements
- [x] Analyse product catalogue
- [x] Design architecture and API contracts
- [x] Create folder structure and documentation
- [x] Implement AI service: model loader, catalogue loader, feature engineering
- [x] Implement `/recommend` endpoint
- [x] Implement `/optimise-hamper` endpoint
- [x] Implement `/health` and `/catalogue` endpoints
- [x] Write `requirements.txt` for ai-service
- [x] Write `.env.example` files for all services

## Phase 2 — Backend API (Implemented)

**Goal:** Express API connecting frontend to AI service and MongoDB.

- [x] Initialise Express project with TypeScript
- [x] MongoDB Atlas connection and Mongoose models (User, Hamper, Quotation, Feedback, Order)
- [x] `POST /api/v1/hampers/recommend` and `/optimise` — AI service proxy
- [x] Authenticated hamper create/read/update/delete and catalogue-backed prices
- [x] `GET /api/v1/catalogue` — serve/filter catalogue data
- [x] Authenticated quotation PDF generation and download
- [x] Authenticated feedback and order APIs
- [x] Authentication (bcrypt/JWT), error handling, and request validation (Zod)
- [x] Atlas CRUD/reconnect smoke-test script (requires developer-provided Atlas credentials)

## Phase 3 — PDF Quotation Polish

**Goal:** Refine PDF quotations with a final visual template and product imagery.

- [x] Generate PDF quotations and save under `Velora_Project_Assets/quotations/`
- [x] Include listed prices, data-status warnings, and mandatory price disclaimer
- [x] Return authenticated download URL via backend
- [ ] Add product images and finalize visual template

## Phase 4 — Frontend (React + Vite)

**Goal:** Multi-step hamper configuration wizard.

- [x] Vite + React 18 + TypeScript scaffold
- [x] Stage 1 foundation: design tokens, public navigation, role-aware route layouts, creation progress, dashboards, shared UI, and route placeholders
- [x] Stage 2 public website: homepage, live catalogue search/filter/sort/details, how-it-works, about, sustainability evidence, supplier information, FAQ, and contact form validation
- [x] Serve actual catalogue product images with a missing-image fallback
- [x] Add public navigation/footer links and responsive public-page layouts
- [ ] Configure a backend contact-submission endpoint; the current form intentionally does not transmit messages
- [ ] Step 1: Occasion & recipient type
- [ ] Step 2: Budget & recipient count
- [ ] Step 3: Category & material preferences
- [ ] Step 4: Sustainability priority
- [ ] Step 5: Review AI recommendations
- [ ] Step 6: Customise hamper (add/remove products)
- [ ] Step 7: Packaging & branding options
- [ ] Step 8: Quotation generation & download
- [x] Product image display with fallback
- [x] Price disclaimer UI component

## Phase 5 — Polish & Integration

**Goal:** End-to-end tested, production-ready application.

- [ ] End-to-end flow testing
- [ ] Feedback collection UI
- [ ] Error states and loading states
- [ ] Responsive design
- [ ] Environment-specific configuration
- [ ] Docker Compose for local development

## Stage 7 — Final Preview, Quotation, and Enquiry

- [x] Preview the saved hamper with its actual products, positions, branding, ribbon, and gift card
- [x] Collect and backend-validate company, billing, delivery, occasion, recipient, and date details
- [x] Persist an owned catalogue-price snapshot with itemised per-hamper and bulk quantities
- [x] Generate authenticated PDF downloads from the persisted snapshot
- [x] Keep packaging, customisation, delivery, discount, and tax amounts pending until verified
- [x] Submit authenticated, deduplicated enquiries and show customer quotation/enquiry statuses
- [ ] Include a visual hamper thumbnail in the PDF; the final preview page retains the actual designer canvas

---

## Constraints (All Phases)

- scikit-learn must remain at 1.6.1 (model compatibility)
- Product IDs KOT001–KOT030 must not be altered
- All prices must display the price disclaimer from `price_usage_note`
- Stock and MOQ fields must display as "Unverified — contact Kottravai"
- Sustainability claims must only reflect `sustainability_evidence_note` content
- The model's `label_note` must be surfaced in the UI when showing recommendations
