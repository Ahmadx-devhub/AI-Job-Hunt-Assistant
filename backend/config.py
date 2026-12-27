"""Configuration from backend/.env; never commit the real .env."""
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
PROVIDER = os.getenv("LLM_PROVIDER", "demo").strip().lower()
if PROVIDER not in {"demo", "groq", "openai"}:
    raise ValueError("LLM_PROVIDER must be demo, groq or openai")

DATA_DIR = (BASE_DIR / os.getenv("DATA_DIR", "data")).resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)
EMBEDDING_MODE = os.getenv("EMBEDDING_MODE", "auto").lower()
if EMBEDDING_MODE == "auto":
    EMBEDDING_MODE = "hash" if PROVIDER == "demo" else "minilm"
if EMBEDDING_MODE not in {"hash", "minilm"}:
    raise ValueError("EMBEDDING_MODE must be auto, hash or minilm")
ORIGINS = [origin.strip() for origin in os.getenv(
    "FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",") if origin.strip()]
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_RESUME_CHARS = 40_000
MAX_JOB_CHARS = 20_000
