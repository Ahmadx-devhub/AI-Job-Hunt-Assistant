"""Fail closed: require source quotes, then ask a reviewer to assess fidelity."""
import re
from config import PROVIDER
from agents.analyzer import is_quote, contains_skill, DEMO_SKILLS
from agents.state import AgentState
from schemas import ReviewResult
from services.llm import ask_json

MAX_REVISIONS = 2


def evidence_issues(state: AgentState) -> list[str]:
    resume, draft = state["resume_text"], state["draft"]
    issues = []
    for i, bullet in enumerate(draft.bullets, 1):
        if not is_quote(resume, bullet.original):
            issues.append(f"Bullet {i}: original is not a verbatim resume quote.")
        numbers = re.findall(r"\b\d+(?:\.\d+)?%?", bullet.rewritten)
        original_numbers = re.findall(r"\b\d+(?:\.\d+)?%?", bullet.original)
        if any(number not in original_numbers for number in numbers):
            issues.append(f"Bullet {i}: added unsupported numbers or metrics.")
        for skill in set(state["analysis"].missing + DEMO_SKILLS):
            if contains_skill(bullet.rewritten, skill) and not contains_skill(bullet.original, skill):
                issues.append(f"Bullet {i}: introduced skill {skill} not in its source quote.")
    if any(not is_quote(resume, quote) for quote in draft.cover_letter_evidence):
        issues.append("Cover letter contains evidence not present in the resume.")
    # Company/title can mention missing skills without claiming them, so letter
    # semantic claim verification is handled by the independent LLM review.
    return issues


def reviewer(state: AgentState):
    issues = evidence_issues(state)
    if PROVIDER != "demo" and not issues:
        assessment = ask_json(ReviewResult, (
            "Review each rewritten bullet against its original exact quote, and every "
            "candidate claim in the cover letter against the supplied resume and evidence. "
            "Reject any fabricated or implied facts, new metrics, expertise, job skills "
            "not evidenced, dates, outcomes or titles. Also reject weak, irrelevant or "
            "unprofessional drafts. Return actionable issues. Approve only if faithful "
            "and useful. A mention of a job skill as a learning goal is not a claim of ability."
        ), {"resume": state["resume_text"], "job_description": state["job_description"],
            "draft": state["draft"].model_dump()})
        if not assessment.approved or assessment.issues:
            issues.extend(assessment.issues or ["Reviewer rejected the draft; revise for fidelity."])
    approved = not issues
    review = ReviewResult(approved=approved, issues=issues[:15], revisions=state.get("revisions", 0))
    return {"review": review}


def next_after_review(state: AgentState) -> str:
    if state["review"].approved or state.get("revisions", 0) >= MAX_REVISIONS:
        return "finish"
    return "revise"


def revise(state: AgentState):
    return {"revisions": state.get("revisions", 0) + 1}
