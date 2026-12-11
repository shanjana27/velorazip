# Velora — AI-Powered Corporate Gifting Platform

## Project Overview

Velora helps companies create personalised corporate gift hampers based on occasion, recipient type, budget, product categories, materials, sustainability preferences, and packaging requirements.

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite + TypeScript |
| Backend | Node.js 24 + Express 5 |
| Database | MongoDB Atlas (via Mongoose 8) |
| AI Service | Python 3.13 + FastAPI |
| AI Model | Random Forest (scikit-learn 1.6.1) |

---

## Services & Ports

| Service | Port |
|---|---|
| Frontend (dev) | 5173 |
| Backend API | 4000 |
| AI Service | 8000 |
| MongoDB Atlas | Cloud |

---

## Quick Start

```bash
# 1. AI Service
cd ai-service
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
# Run AI tests and dependency audit:
pytest
pip-audit -r requirements.txt

# 2. Backend
cd backend
npm install
# Copy .env.example to .env, then set the MongoDB Atlas URI and JWT secret.
npm run dev
# In another backend terminal: npm run test:api; npm run test:atlas (requires Atlas credentials)

# 3. Frontend
cd frontend
npm install
npm run dev
```

Use `pip install -r requirements.txt` for runtime-only AI installs without test and audit tools.

---

## Folder Structure

```
Velora/
├── Velora_Project_Assets/          # Original assets — DO NOT MODIFY
│   └── Velora_Project_Assets/
│       ├── catalogue/              # Velora_Final_Product_Catalogue.csv
│       ├── feedback/               # Velora_Customer_Feedback.csv
│       ├── models/                 # velora_recommendation_model.joblib
│       ├── product_images/         # KOT001.jpg … KOT030.jpg
│       └── quotations/             # (empty — output directory)
├── ai-service/                     # Python FastAPI recommendation service
├── backend/                        # Node.js Express API
├── frontend/                       # React + Vite SPA
└── docs/                           # Architecture and API documentation
```

---

## Development Phases

See `docs/ROADMAP.md` for the full phased development plan.
