"""Integration tests using real SQLite, Chroma and LangGraph, without API keys."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, Mock

# Set config BEFORE importing the application; never touch a user's actual data.
TEMP = tempfile.TemporaryDirectory()
os.environ["DATA_DIR"] = TEMP.name
os.environ["LLM_PROVIDER"] = "demo"
os.environ["EMBEDDING_MODE"] = "hash"

from fastapi.testclient import TestClient
from main import app
from agents.analyzer import contains_skill, verified_analysis
from agents.reviewer import evidence_issues
from schemas import RawAnalysis, SkillEvidence, ReviewResult, DraftResult, Bullet
from services.embeddings import retrieve, index_resume

SAMPLE_PDF = Path(__file__).resolve().parents[2] / "examples" / "sample-resume.pdf"


class JobHuntTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client_context = TestClient(app)
        cls.client = cls.client_context.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client_context.__exit__(None, None, None)

    def create_sample(self):
        sample = self.client.post("/applications/sample").json()
        response = self.client.post("/applications", json={
            "resume_id": sample["resume"]["id"], "company": sample["company"],
            "job_title": sample["job_title"], "job_description": sample["job_description"],
        })
        self.assertEqual(response.status_code, 201)
        return response.json()

    def run_stream(self, application_id, mode="full"):
        response = self.client.post(f"/applications/{application_id}/stream", json={"mode": mode})
        self.assertEqual(response.status_code, 200)
        events = [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]
        self.assertEqual(events[-1]["type"], "result", events)
        return events

    def test_health_and_validation(self):
        self.assertEqual(self.client.get("/health").json()["provider"], "demo")
        self.assertEqual(self.client.post("/applications", json={}).status_code, 422)
        self.assertEqual(self.client.get("/applications/does-not-exist").status_code, 404)
        self.assertEqual(self.client.post("/resume/upload", files={"file": ("fake.pdf", b"wrong", "application/pdf")}).status_code, 400)
        self.assertEqual(self.client.post("/resume/upload", files={"file": ("bad.txt", b"hello")}).status_code, 400)
        self.assertEqual(self.client.post("/resume/upload", files={"file": ("big.pdf", b"%PDF-" + b"x"*(5*1024*1024))}).status_code, 413)

    def test_real_pdf_upload_and_cleanup(self):
        with SAMPLE_PDF.open("rb") as file:
            response = self.client.post("/resume/upload", files={"file": ("resume.pdf", file, "application/pdf")})
        self.assertEqual(response.status_code, 201, response.text)
        resume = response.json()
        self.assertIn("Alex Morgan", resume["preview"])
        self.assertGreater(resume["characters"], 100)
        self.assertEqual(self.client.delete("/resume/"+resume["id"]).status_code, 204)

    def test_real_uploaded_resume_nonstream_endpoints(self):
        with SAMPLE_PDF.open("rb") as file:
            resume = self.client.post("/resume/upload", files={"file": ("resume.pdf", file, "application/pdf")}).json()
        from services.demo_data import SAMPLE_JOB
        app = self.client.post("/applications", json={"resume_id": resume["id"],
            "job_title":"AI Engineer", "company":"Sample Company", "job_description":SAMPLE_JOB}).json()
        id = app["id"]
        analysis = self.client.post(f"/applications/{id}/analyze")
        self.assertEqual(analysis.status_code, 200, analysis.text)
        self.assertGreater(analysis.json()["analysis"]["score"], 0)
        generated = self.client.post(f"/applications/{id}/generate")
        self.assertEqual(generated.status_code, 200, generated.text)
        self.assertTrue(generated.json()["review"]["approved"])
        self.assertIsNotNone(generated.json()["draft"])

    def test_full_stream_and_tracking_and_interview(self):
        application = self.create_sample()
        id = application["id"]
        events = self.run_stream(id)
        result = events[-1]["application"]
        self.assertEqual(result["analysis"]["score"], 73)
        self.assertEqual(set(result["analysis"]["missing"]), {"Docker", "AWS", "LangGraph"})
        self.assertTrue(result["review"]["approved"])
        self.assertIsNotNone(result["draft"])
        self.assertTrue(any(e.get("node") == "writer" for e in events))
        question = self.client.post("/interview/generate", json={"application_id": id}).json()["questions"][0]
        feedback = self.client.post("/interview/feedback", json={"application_id": id,
            "question": question, "answer": "I built a FastAPI app and then tested the endpoints."})
        self.assertEqual(feedback.status_code, 200)
        self.assertIn("score", feedback.json())
        self.assertEqual(self.client.patch("/applications/"+id, json={"status": "interview"}).json()["status"], "interview")
        saved = self.client.get("/applications/"+id).json()
        self.assertEqual(saved["status"], "interview")
        self.assertEqual(saved["draft"], result["draft"])
        self.assertEqual(self.client.delete("/resume/"+result["resume_id"]).status_code, 409)
        self.assertEqual(self.client.delete("/applications/"+id).status_code, 204)
        self.assertEqual(self.client.delete("/resume/"+result["resume_id"]).status_code, 204)

    def test_analysis_only(self):
        app = self.create_sample()
        events = self.run_stream(app["id"], "analyze")
        self.assertFalse(any(e.get("node") == "writer" for e in events))
        self.assertIsNone(events[-1]["application"]["draft"])

    def test_reviewer_revisions_have_hard_limit(self):
        app = self.create_sample()
        def always_reject(state):
            return {"review": ReviewResult(approved=False, issues=["Test reviewer rejection"],
                                           revisions=state.get("revisions", 0))}
        with patch("agents.workflow.reviewer", always_reject):
            events = self.run_stream(app["id"])
        result = events[-1]["application"]
        self.assertEqual(result["review"]["revisions"], 2)
        self.assertFalse(result["review"]["approved"])
        self.assertIsNone(result["draft"])
        self.assertEqual(sum(e.get("node") == "revise" for e in events), 2)
        self.assertEqual(sum(e.get("node") == "reviewer" and bool(e.get("done")) for e in events), 3)

    def test_reviewer_can_accept_after_revision(self):
        app = self.create_sample()
        def reject_once(state):
            n = state.get("revisions", 0)
            return {"review": ReviewResult(approved=n > 0, issues=[] if n else ["Revise"],
                                           revisions=n)}
        with patch("agents.workflow.reviewer", reject_once):
            result = self.run_stream(app["id"])[-1]["application"]
        self.assertEqual(result["review"]["revisions"], 1)
        self.assertTrue(result["review"]["approved"])
        self.assertIsNotNone(result["draft"])

    def test_grounding_checks(self):
        self.assertFalse(contains_skill("JavaScript", "Java"))
        raw = RawAnalysis(required_skills=["Python", "Docker", "AWS"], evidence=[
            SkillEvidence(skill="Python", evidence="Built Python APIs."),
            SkillEvidence(skill="Docker", evidence="No experience with Docker."),
            SkillEvidence(skill="AWS", evidence="Used AWS at a fake company.")])
        resume = "Built Python APIs. No experience with Docker."
        analysis = verified_analysis(raw, resume, "Skills: Python, Docker, AWS.")
        self.assertEqual([item.skill for item in analysis.matched], ["Python"])
        self.assertEqual(set(analysis.missing), {"AWS", "Docker"})
        state = {"resume_text": resume, "analysis": analysis,
                 "draft": DraftResult(bullets=[Bullet(original="Built Python APIs.", rewritten="Built 20 Python APIs on AWS.")],
                       cover_letter="This is a fictional draft for testing.", cover_letter_evidence=["Fake quote"])}
        self.assertGreaterEqual(len(evidence_issues(state)), 3)

    def test_structured_llm_response_retry(self):
        from services.llm import ask_json
        from schemas import QuestionSet
        fake_llm = Mock()
        fake_llm.invoke.side_effect = [
            Mock(content="not JSON"),
            Mock(content='{"questions":["What is FastAPI?"]}'),
        ]
        with patch("services.llm.get_llm", return_value=fake_llm):
            result = ask_json(QuestionSet, "Return one question", {"job": "Developer"})
        self.assertEqual(result.questions, ["What is FastAPI?"])
        self.assertEqual(fake_llm.invoke.call_count, 2)

    def test_chroma_isolates_resume_ids(self):
        index_resume("test-resume-a", "Python FastAPI web app.")
        index_resume("test-resume-b", "Docker Kubernetes cloud service.")
        docs = retrieve("test-resume-a", "Docker cloud", "Python FastAPI web app.")
        self.assertTrue(docs)
        self.assertTrue(all("Docker" not in doc for doc in docs))


if __name__ == "__main__":
    unittest.main()
