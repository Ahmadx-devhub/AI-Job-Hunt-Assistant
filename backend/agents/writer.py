"""Draft from resume evidence only; revision feedback is passed through shared state."""
from config import PROVIDER
from schemas import Bullet, DraftResult
from services.llm import ask_json
from agents.state import AgentState
from agents.analyzer import contains_skill


def demo_draft(state: AgentState) -> DraftResult:
    resume = state["resume_text"]
    matched = [item.skill for item in state["analysis"].matched]
    lines = [line.strip() for line in resume.splitlines() if len(line.strip()) >= 30]
    # Rank real bullet-like lines above headings and skill lists.
    bullets = [line for line in lines if line.startswith(("-", "•", "*"))] or lines
    bullets.sort(key=lambda line: sum(contains_skill(line, s) for s in matched), reverse=True)
    originals = [line[:1200] for line in bullets[:3]] or [resume[:500]]
    rewritten = [Bullet(original=line, rewritten=line.lstrip("-•* ").strip() or line) for line in originals]
    # Only the original claims are restated. Demo doesn't pretend to be a real LLM.
    letter = (
        "Dear Hiring Team,\n\n"
        f"I am interested in the {state['job_title']} position at {state['company']}. "
        "My resume includes the following relevant experience:\n\n"
        + "\n".join("- " + b.rewritten for b in rewritten)
        + "\n\nI would welcome an opportunity to discuss how my background aligns with this role. "
          "Thank you for your consideration.\n\nSincerely,\n[Your name]"
    )
    return DraftResult(bullets=rewritten, cover_letter=letter, cover_letter_evidence=originals)


def writer(state: AgentState):
    if PROVIDER == "demo":
        draft = demo_draft(state)
    else:
        previous = state.get("review")
        draft = ask_json(DraftResult, (
            "Rewrite 1-6 existing resume bullets that are relevant to this job. "
            "Every original must be an EXACT quote from the resume, and its rewrite "
            "may only restate claims already in that quote. No new metrics, tools, titles, "
            "employment, responsibilities, impact, education or proficiency. Missing job "
            "skills must NOT become candidate skills. Draft a concise professional cover "
            "letter using the job title/company and ONLY supported resume facts; include "
            "verbatim resume quotes as cover_letter_evidence for ALL candidate claims. "
            "Do not imply attendance, experience or skill level not supported. "
            "If review issues are provided, fix them; do not add claims."
        ), {"resume": state["resume_text"], "job_description": state["job_description"],
            "job_title": state["job_title"], "company": state["company"],
            "analysis": state["analysis"].model_dump(), "retrieved_resume_chunks": state["context"],
            "previous_draft": state["draft"].model_dump() if state.get("draft") else None,
            "review_issues": previous.issues if previous else []})
    return {"draft": draft}
