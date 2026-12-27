"""TypedDict is the shared state passed between LangGraph nodes."""
from typing_extensions import TypedDict
from schemas import AnalysisResult, DraftResult, ReviewResult


class AgentState(TypedDict, total=False):
    resume_text: str
    job_description: str
    job_title: str
    company: str
    context: list[str]
    analysis: AnalysisResult
    draft: DraftResult | None
    review: ReviewResult
    revisions: int
    mode: str
