"""The FastAPI entry point. Run from backend: uvicorn main:app --reload."""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from config import ORIGINS, PROVIDER, EMBEDDING_MODE
from database import Base, engine
import models  # Registers tables before create_all.
from routes import resume, applications, interview


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="AI Job Hunt Assistant", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS,
                   allow_credentials=False, allow_methods=["*"], allow_headers=["*"])
app.include_router(resume.router)
app.include_router(applications.router)
app.include_router(interview.router)


@app.get("/health")
def health():
    return {"status": "ok", "provider": PROVIDER, "embedding_mode": EMBEDDING_MODE}
