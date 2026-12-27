# Huntwise — AI Job Hunt Assistant

A hands-on learning project using React, Vite, Tailwind CSS, FastAPI, LangGraph, SQLAlchemy/SQLite and ChromaDB. Upload a text-based resume PDF, compare it with a job, generate grounded drafts, practice interviews and track applications.

## What works

- **Resume upload:** PDF extension/signature validation, 5 MB limit, 30 page limit, text extraction and persistent Chroma indexing.
- **Match:** verified resume quotes for job skill terms, transparent percentage, missing evidence list.
- **Tailored documents:** rewritten bullets, cover letter, exact source quotes, copy/download.
- **Reviewer:** deterministic evidence/metric/skill checks and an LLM quality review in AI mode; maximum two revision loops. Rejected drafts are not released.
- **Live progress:** actual LangGraph node events streamed from FastAPI to React via SSE.
- **Interview:** questions specific to an application, answer scores and coaching.
- **Tracker:** saved applications, status changes, search, filter, deletion, resume management.

## 1. Get started (Linux / macOS)

Requirements: **Python 3.11 or 3.12** (3.12 was tested), **Node.js 20.19+ or 22+**, npm. Run the following in two terminals after unzipping.

### Terminal A — FastAPI

```bash
cd AI-Job-Hunt-Assistant/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python -m uvicorn main:app --reload --port 8000
```

If you already use **uv** on Linux, you can create the environment with `uv venv --python 3.12` and run `uv pip install --python .venv/bin/python -r requirements.txt` instead of the first three environment commands.

On fish shell, activate with `source .venv/bin/activate.fish`, or use `.venv/bin/python`. On Windows PowerShell, activate with `.venv\Scripts\Activate.ps1`; copy the environment file with `Copy-Item .env.example .env`.

- API: http://localhost:8000/health
- Interactive Swagger docs: http://localhost:8000/docs

### Terminal B — React

```bash
cd AI-Job-Hunt-Assistant/frontend
npm ci
npm run dev
```

Open **http://localhost:5173**. Vite forwards all `/api` requests to FastAPI. If it selects another port, stop the existing dev server or update `FRONTEND_ORIGINS` as appropriate.

The first screen has **Try sample**: load a fictional candidate and job, then choose **Analyze & tailor**. No API key is needed in demo mode. You can also upload `examples/sample-resume.pdf` and paste any job description.

## 2. Enable real LLM agents

Edit **backend/.env**. Do not paste your keys into the browser or commit this file.

**Groq** (recommended for the learner who already uses Groq):

```dotenv
LLM_PROVIDER=groq
GROQ_API_KEY=your_actual_key
GROQ_MODEL=llama-3.3-70b-versatile
EMBEDDING_MODE=auto
```

**OpenAI**:

```dotenv
LLM_PROVIDER=openai
OPENAI_API_KEY=your_actual_key
OPENAI_MODEL=gpt-4.1-mini
EMBEDDING_MODE=auto
```

Pick a currently available model in your provider account if the example model is unavailable. Restart Uvicorn after changing the environment. The browser's mode indicator reflects the chosen provider, not whether your account key has been authenticated. The first LLM request verifies the key and model in practice.

**Demo vs real:** Demo uses simple rule-based matching, extractive bullet selection, templated letter generation and a length/structure feedback heuristic. It still uses real LangGraph, Chroma and SQLite. It is not a substitute for LLM coaching. In real mode, `auto` uses Chroma's MiniLM (ONNX) embedding function, which needs internet for the first model download. If unavailable, use `EMBEDDING_MODE=hash` explicitly for offline lexical retrieval (not semantic embeddings).

Existing resume chunks are re-indexed on demand when changing embedding mode.

## 3. Application workflow

```mermaid
flowchart TD
    A[Upload PDF + save job] --> B[Chroma: retrieve resume evidence]
    B --> C[Analyzer: verified skills]
    C -->|Analysis only| H[Save match in SQLite]
    C -->|Full workflow| D[Writer: bullets + letter]
    D --> E[Reviewer: evidence + quality]
    E -->|Approved| F[Save match + approved draft]
    E -->|Weak and revisions below 2| G[Increment revision count]
    G --> D
    E -->|Still weak after 2 revisions| I[Save match + review issues; withhold draft]
    F --> J[Interview Coach on demand]
    H --> J
    I --> J
```

The interviewer is an independent on-demand feature, not part of the drafting loop.

### Match calculation

`round(100 * number_of_verified_skill_terms / number_of_identified_job_skill_terms)`

This is literal evidence alignment. It does not evaluate hiring likelihood, seniority, experience duration or all job requirements. Aliases, abbreviations and negation can be challenging; a zero or missing score is not proof of no skill.

## 4. API reference

All endpoints are available in Swagger. From the frontend, prepend `/api` to the paths (Vite removes that prefix). Direct FastAPI requests use the paths as shown.

| Method | Path | Purpose |
|---|---|---|
| GET | /health | Server and configured provider |
| POST | /resume/upload | multipart form field `file`: validate, extract and index PDF |
| GET | /resume | List saved resume metadata and preview |
| DELETE | /resume/{id} | Delete unused resume text and embeddings |
| POST | /applications/sample | Load fictional resume and job inputs |
| POST | /applications | Create a saved application with resume ID, job title/company/JD |
| GET | /applications | Application history |
| GET | /applications/{id} | Read one application |
| PATCH | /applications/{id} | Change status: saved, applied, interview, offer, rejected |
| DELETE | /applications/{id} | Delete application, keep resume separately |
| POST | /applications/{id}/analyze | Run analyzer only, return JSON |
| POST | /applications/{id}/generate | Analyze, draft and review, return JSON |
| POST | /applications/{id}/stream | SSE with body `{"mode":"full"}` or analyze/generate |
| POST | /interview/generate | Body `{"application_id":"..."}` |
| POST | /interview/feedback | Application ID, question, answer |

Streaming uses POST because it initiates work and writes results. The frontend uses fetch + ReadableStream rather than EventSource (GET-only).

## 5. Test and build

From **backend** with the virtual environment active:

```bash
python -m unittest discover -s tests -v
```

The tests use a temporary data directory and demo mode, so they do not consume API credits or touch your saved data. They test actual PDF upload, malformed/oversized upload rejection, match and stream, persistence, status updates, interview feedback, analysis-only, Chroma isolation, quote checks, and both reviewer loop paths.

From **frontend**:

```bash
npm run build
npm run preview
```

Keep the backend running for the preview. The build creates `dist/`, which can be served by a web server. For a separate deployment, set `VITE_API_URL` before the build and allow the frontend origin on the backend. This learning app is **local/single-user**, not deployment-ready for unrelated users.

## 6. Data privacy and limitations

SQLite stores resume text, application details, approved drafts and review metadata in `backend/data/applications.db`. Chroma stores chunks/embeddings under `backend/data/chroma/`. The original uploaded PDF is not kept. In real LLM mode, resume text, job descriptions and interview answers are sent to your selected API provider. Use a redacted resume if necessary. Avoid uploading sensitive identity, address, or contact data that the agents don't need.

There is no authentication or multi-user authorization; keep both servers on localhost. No browser API keys, no third-party backend services besides your chosen LLM (and model download for MiniLM). Data remains unencrypted on disk; remove applications and then unused resumes through the tracker or stop the backend and remove the local data directory to reset everything. Interview sessions are transient in the frontend, not stored in SQLite. SSE emits node-level progress, not token-by-token text streaming.

Grounding checks reduce hallucinations but do not guarantee that every LLM phrasing is accurate. Review the final documents manually before submitting. Scanned/image-only PDFs need OCR outside this app. The demo's predefined skill dictionary covers common software and data roles, not all professions. No automatic job submission, email sending or ATS integration.

**Next:** read `LEARNING_GUIDE.md` for every file explained and an end-to-end code-reading roadmap.

See `TEST_REPORT.md` for the actual verification results and remaining limitations.
