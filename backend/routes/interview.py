"""Question generation and feedback endpoints."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from agents.interview_coach import generate_questions, feedback
from database import get_db
from models import Resume
from routes.applications import find_application, error_message
from schemas import InterviewRequest, FeedbackRequest, QuestionSet, Feedback

router = APIRouter(prefix="/interview", tags=["Interview"])


def get_context(db: Session, app_id: str):
    app = find_application(db, app_id)
    resume = db.get(Resume, app.resume_id)
    if not resume:
        raise HTTPException(404, "Resume not found.")
    return app, resume.text


@router.post("/generate", response_model=QuestionSet)
def questions(data: InterviewRequest, db: Session = Depends(get_db)):
    app, text = get_context(db, data.application_id)
    try:
        return generate_questions(app, text)
    except Exception as exc:
        raise HTTPException(503, error_message(exc))


@router.post("/feedback", response_model=Feedback)
def evaluate(data: FeedbackRequest, db: Session = Depends(get_db)):
    app, text = get_context(db, data.application_id)
    try:
        return feedback(app, text, data.question, data.answer)
    except Exception as exc:
        raise HTTPException(503, error_message(exc))
