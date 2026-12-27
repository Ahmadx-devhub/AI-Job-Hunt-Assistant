"""Pydantic schemas describe API inputs and structured agent output."""
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, ConfigDict, field_validator

Status = Literal["saved", "applied", "interview", "offer", "rejected"]


class ResumeOut(BaseModel):
    id: str
    filename: str
    preview: str
    characters: int


class ApplicationCreate(BaseModel):
    resume_id: str
    job_title: str = Field(min_length=2, max_length=120)
    company: str = Field(min_length=1, max_length=120)
    job_description: str = Field(min_length=30, max_length=20_000)

    @field_validator("job_title", "company", "job_description", mode="before")
    @classmethod
    def strip_strings(cls, value):
        return value.strip() if isinstance(value, str) else value


class ApplicationUpdate(BaseModel):
    status: Status


class SkillEvidence(BaseModel):
    skill: str = Field(min_length=1, max_length=100)
    evidence: str = Field(min_length=1, max_length=600)


class RawAnalysis(BaseModel):
    required_skills: list[str] = Field(max_length=30)
    evidence: list[SkillEvidence] = Field(max_length=30)


class AnalysisResult(BaseModel):
    score: int | None = Field(default=None, ge=0, le=100)
    matched: list[SkillEvidence]
    missing: list[str]
    required_skills: list[str]
    summary: str


class Bullet(BaseModel):
    original: str = Field(min_length=1, max_length=1500)
    rewritten: str = Field(min_length=1, max_length=1500)


class DraftResult(BaseModel):
    bullets: list[Bullet] = Field(min_length=1, max_length=6)
    cover_letter: str = Field(min_length=20, max_length=4500)
    cover_letter_evidence: list[str] = Field(min_length=1, max_length=10)


class ReviewResult(BaseModel):
    approved: bool
    issues: list[str] = Field(max_length=15)
    revisions: int = 0


class ApplicationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    resume_id: str
    job_title: str
    company: str
    job_description: str
    status: Status
    analysis: AnalysisResult | None = None
    draft: DraftResult | None = None
    review: ReviewResult | None = None
    created_at: datetime
    updated_at: datetime


class RunRequest(BaseModel):
    mode: Literal["analyze", "generate", "full"] = "full"


class InterviewRequest(BaseModel):
    application_id: str


class QuestionSet(BaseModel):
    questions: list[str] = Field(min_length=1, max_length=8)


class FeedbackRequest(InterviewRequest):
    question: str = Field(min_length=5, max_length=1000)
    answer: str = Field(min_length=5, max_length=5000)

    @field_validator("question", "answer", mode="before")
    @classmethod
    def strip_answer(cls, value):
        return value.strip() if isinstance(value, str) else value


class Feedback(BaseModel):
    score: int = Field(ge=0, le=100)
    strengths: list[str] = Field(max_length=5)
    improvements: list[str] = Field(max_length=5)
    sample_answer_guidance: str
