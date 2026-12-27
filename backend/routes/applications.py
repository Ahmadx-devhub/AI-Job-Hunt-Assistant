"""Application CRUD and live workflow streaming with server-sent events."""
import json
import logging
from threading import Lock
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session
from agents.workflow import run_events
from database import SessionLocal, get_db
from models import Application, Resume
from schemas import ApplicationCreate, ApplicationOut, ApplicationUpdate, RunRequest
from services.demo_data import SAMPLE_RESUME, SAMPLE_JOB
from routes.resume import save_resume, as_resume_out

router = APIRouter(prefix="/applications", tags=["Applications"])
logger = logging.getLogger(__name__)
# Single-process guard (the learning app uses one Uvicorn worker).
running = set()
guard = Lock()


def find_application(db: Session, application_id: str):
    app = db.get(Application, application_id)
    if app is None:
        raise HTTPException(404, "Application not found.")
    return app


def create_application(db: Session, data: ApplicationCreate):
    if not db.get(Resume, data.resume_id):
        raise HTTPException(404, "Resume not found. Upload it first.")
    app = Application(id=str(uuid4()), **data.model_dump())
    db.add(app)
    db.commit()
    db.refresh(app)
    return app


@router.post("", response_model=ApplicationOut, status_code=201)
def create(data: ApplicationCreate, db: Session = Depends(get_db)):
    return create_application(db, data)


@router.post("/sample", status_code=201)
def sample(db: Session = Depends(get_db)):
    resume = save_resume(db, "sample-resume.pdf (fictional text)", SAMPLE_RESUME)
    return {"resume": as_resume_out(resume), "job_title": "Junior AI Engineer",
            "company": "Example Labs", "job_description": SAMPLE_JOB}


@router.get("", response_model=list[ApplicationOut])
def list_applications(db: Session = Depends(get_db)):
    return db.scalars(select(Application).order_by(Application.updated_at.desc())).all()


@router.get("/{application_id}", response_model=ApplicationOut)
def get(application_id: str, db: Session = Depends(get_db)):
    return find_application(db, application_id)


@router.patch("/{application_id}", response_model=ApplicationOut)
def update(application_id: str, data: ApplicationUpdate, db: Session = Depends(get_db)):
    app = find_application(db, application_id)
    app.status = data.status
    db.commit()
    db.refresh(app)
    return app


@router.delete("/{application_id}", status_code=204)
def delete(application_id: str, db: Session = Depends(get_db)):
    with guard:
        if application_id in running:
            raise HTTPException(409, "Wait for the current agent run to finish.")
        db.delete(find_application(db, application_id))
        db.commit()


def process(application_id: str, mode: str):
    """Generator shared by REST and SSE. Persist only completed, reviewed results."""
    with guard:
        if application_id in running:
            raise HTTPException(409, "An agent run is already active for this application.")
        running.add(application_id)
    try:
        with SessionLocal() as db:
            app = find_application(db, application_id)
            resume = db.get(Resume, app.resume_id)
            if not resume:
                raise HTTPException(404, "Resume not found.")
            resume_text = resume.text
        for event in run_events(app, resume_text, mode):
            if event["type"] != "result":
                yield event
                continue
            state = event["state"]
            with SessionLocal() as db:
                current = find_application(db, application_id)
                current.analysis = state["analysis"].model_dump()
                if mode != "analyze":
                    current.review = state["review"].model_dump()
                    # A rejected draft never reaches the UI as ready-to-use content.
                    current.draft = state["draft"].model_dump() if state["review"].approved else None
                db.commit()
                db.refresh(current)
                result = ApplicationOut.model_validate(current).model_dump(mode="json")
            yield {"type": "result", "application": result}
    finally:
        with guard:
            running.discard(application_id)


def error_message(exc):
    if isinstance(exc, HTTPException):
        return exc.detail
    # Never send stack traces, API keys, provider payloads or resume data to clients.
    logger.warning("Agent run failed (%s)", type(exc).__name__)
    return "Agent run failed. Check your API key, model name, embedding setup or network, then retry."


def run_sync(application_id: str, mode: str):
    try:
        for event in process(application_id, mode):
            if event["type"] == "result":
                result = event["application"]
        return result
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(503, error_message(exc))


@router.post("/{application_id}/analyze", response_model=ApplicationOut)
def analyze(application_id: str):
    return run_sync(application_id, "analyze")


@router.post("/{application_id}/generate", response_model=ApplicationOut)
def generate(application_id: str):
    return run_sync(application_id, "generate")


@router.post("/{application_id}/stream")
def stream(application_id: str, data: RunRequest, db: Session = Depends(get_db)):
    find_application(db, application_id)

    def events():
        try:
            for event in process(application_id, data.mode):
                yield "data: " + json.dumps(event, ensure_ascii=False) + "\n\n"
        except Exception as exc:
            yield "data: " + json.dumps({"type": "error", "message": error_message(exc)}) + "\n\n"

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
