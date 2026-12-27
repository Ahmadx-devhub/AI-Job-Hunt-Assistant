"""LangGraph routes nodes and streams each completed state update."""
from agents.state import AgentState
from agents.analyzer import analyzer
from agents.writer import writer
from agents.reviewer import reviewer, revise, next_after_review
from services.embeddings import retrieve
from schemas import AnalysisResult

LABELS = {
    "analyzer": "Skill analysis completed",
    "writer": "Grounded draft created",
    "reviewer": "Draft review completed",
    "revise": "Revision requested",
}


def build_graph(mode: str):
    from langgraph.graph import StateGraph, START, END
    graph = StateGraph(AgentState)
    graph.add_node("analyzer", analyzer)
    graph.add_edge(START, "analyzer")
    if mode == "analyze":
        graph.add_edge("analyzer", END)
    else:
        graph.add_node("writer", writer)
        graph.add_node("reviewer", reviewer)
        graph.add_node("revise", revise)
        graph.add_edge("analyzer", "writer")
        graph.add_edge("writer", "reviewer")
        graph.add_conditional_edges("reviewer", next_after_review,
                                    {"finish": END, "revise": "revise"})
        graph.add_edge("revise", "writer")
    return graph.compile()


def run_events(application, resume_text: str, mode: str):
    """Yield safe progress data and return the final state in the last event."""
    yield {"type": "progress", "node": "retrieval", "message": "Retrieving relevant resume evidence…"}
    context = retrieve(application.resume_id, application.job_description, resume_text)
    state: AgentState = {
        "resume_text": resume_text, "job_description": application.job_description,
        "job_title": application.job_title, "company": application.company,
        "context": context, "mode": mode, "revisions": 0, "draft": None,
    }
    yield {"type": "progress", "node": "retrieval", "message": f"Retrieved {len(context)} resume chunks.", "done": True}
    yield {"type": "progress", "node": "analyzer", "message": "Comparing skills and verifying evidence…"}
    for update in build_graph(mode).stream(state, stream_mode="updates",
                                             config={"recursion_limit": 20}):
        for node, changes in update.items():
            if node not in LABELS or not changes:
                continue
            state.update(changes)
            event = {"type": "progress", "node": node, "message": LABELS[node], "done": True,
                     "revisions": state.get("revisions", 0)}
            if node == "reviewer":
                event["message"] = "Draft approved" if state["review"].approved else "Review found issues"
                event["approved"] = state["review"].approved
            yield event
            if node == "analyzer" and mode != "analyze":
                yield {"type": "progress", "node": "writer", "message": "Writing from verified resume facts…"}
            if node == "writer":
                yield {"type": "progress", "node": "reviewer", "message": "Checking claims against original evidence…"}
            if node == "revise":
                yield {"type": "progress", "node": "writer", "message": "Revising draft…"}
    yield {"type": "result", "state": state}
