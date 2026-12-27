"""Upload a validated resume, index text, and store it locally."""
from uuid import uuid4
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from database import get_db, SessionLocal
from models import Application, Resume
from schemas import ResumeOut
from services.pdf_reader import extract_pdf
from services.embeddings import index_resume, delete_resume_vectors

router = APIRouter(prefix="/resume", tags=["Resumes"])


def as_resume_out(resume: Resume):
    return ResumeOut(id=resume.id, filename=resume.filename, preview=resume.text[:350],
                     characters=len(resume.text))


def save_resume(db: Session, filename: str, text: str):
    resume = Resume(id=str(uuid4()), filename=filename, text=text)
    try:
        index_resume(resume.id, text)
        db.add(resume)
        db.commit()
    except Exception:
        db.rollback()
        try:
            delete_resume_vectors(resume.id)
        except Exception:
            pass
        raise HTTPException(503, "Could not store resume. Check Chroma and embedding configuration.")
    return resume


def store_uploaded(filename: str, text: str):
    with SessionLocal() as db:
        return as_resume_out(save_resume(db, filename, text))


@router.post("/upload", response_model=ResumeOut, status_code=201)
async def upload(file: UploadFile = File(...)):
    filename, text = await extract_pdf(file)
    return await run_in_threadpool(store_uploaded, filename, text)


@router.get("", response_model=list[ResumeOut])
def list_resumes(db: Session = Depends(get_db)):
    return [as_resume_out(r) for r in db.scalars(select(Resume).order_by(Resume.created_at.desc()))]


@router.delete("/{resume_id}", status_code=204)
def delete_resume(resume_id: str, db: Session = Depends(get_db)):
    resume = db.get(Resume, resume_id)
    if not resume:
        raise HTTPException(404, "Resume not found.")
    if db.scalar(select(Application.id).where(Application.resume_id == resume_id).limit(1)):
        raise HTTPException(409, "Delete applications using this resume before deleting it.")
    try:
        delete_resume_vectors(resume_id)
    except Exception:
        raise HTTPException(503, "Could not delete resume vectors. Try again.")
    db.delete(resume)
    db.commit()
