from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from app.services.model_loader import get_model_bundle
from app.services.catalogue_loader import get_images_dir
from app.routers import recommend, catalogue, health, internal_catalogue


@asynccontextmanager
async def lifespan(app: FastAPI):
    # The backend supplies the MongoDB catalogue snapshot after its database connects.
    get_model_bundle()
    yield


app = FastAPI(
    title="Velora AI Service",
    version="1.0.0",
    description=(
        "AI-powered product recommendation and hamper optimisation service for Velora. "
        "Uses a trained Random Forest classifier (scikit-learn 1.6.1) over 30 Kottravai products."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:4000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve product images at /images/KOTxxx.jpg
images_dir = get_images_dir()
if images_dir.exists():
    app.mount("/images", StaticFiles(directory=str(images_dir)), name="images")

app.include_router(health.router)
app.include_router(recommend.router)
app.include_router(catalogue.router)
app.include_router(internal_catalogue.router)
