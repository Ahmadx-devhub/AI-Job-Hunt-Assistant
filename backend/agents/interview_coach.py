"""On-demand interview questions and feedback, separate from drafting."""
from config import PROVIDER
from schemas import Feedback, QuestionSet
from services.llm import ask_json


def generate_questions(application, resume_text: str) -> QuestionSet:
    analysis = application.analysis or {}
    skills = [x["skill"] for x in analysis.get("matched", [])][:3]
    missing = analysis.get("missing", [])[:1]
    if PROVIDER == "demo":
        questions = [f"Walk me through a project relevant to the {application.job_title} role."]
        questions += [f"How have you used {skill} in a project? Explain a challenge and your approach."
                      for skill in skills]
        questions += [f"If asked to learn {skill}, how would you approach it?" for skill in missing]
        questions += ["Describe a debugging problem you solved and what you learned."]
        return QuestionSet(questions=questions)
    return ask_json(QuestionSet, (
        "Generate 5-6 focused interview questions based on the job and the candidate's "
        "resume. Include technical and behavioral questions. Do not presume expertise "
        "in skills absent from the resume; ask conceptual or learning questions instead."
    ), {"resume": resume_text, "job_description": application.job_description, "analysis": analysis})


def feedback(application, resume_text: str, question: str, answer: str) -> Feedback:
    if PROVIDER == "demo":
        words = len(answer.split())
        structure = any(x in answer.lower() for x in ("because", "result", "learned", "first", "then"))
        score = min(85, 30 + min(words, 50) + (5 if structure else 0))
        return Feedback(score=score,
                        strengths=["Answer submitted.", "Includes some reasoning or sequence."] if structure else ["Answer submitted."],
                        improvements=["Give a concrete example and explain your own contribution.",
                                      "Add a result or lesson only if it actually happened."],
                        sample_answer_guidance="Use Situation → Task → Action → Result. Demo score reflects length and structure only, not technical correctness.")
    return ask_json(Feedback, (
        "Evaluate the answer for relevance, technical correctness, specificity and clarity "
        "(25 points each). Be constructive. Do not validate unverified facts as true "
        "and do not fabricate a first-person sample answer. Provide a suggested structure "
        "or conceptual explanation instead. Score 0-100."
    ), {"resume": resume_text, "job_description": application.job_description,
        "question": question, "answer": answer})
