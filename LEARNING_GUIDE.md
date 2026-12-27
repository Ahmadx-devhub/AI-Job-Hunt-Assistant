# Learn the code — Huntwise

This guide is for a student who already knows FastAPI, React basics, SQLite/PostgreSQL, RAG, Chroma and simple LangGraph graphs. Read it while running the app. Everything in the project uses familiar concepts; there is no Celery, Redis, Docker, microservice framework, CrewAI or authentication system.

## What we built

A local AI application that connects three areas you have practiced separately:

1. FastAPI CRUD + file uploads.
2. Document retrieval + LLM JSON output.
3. LangGraph agents with a conditional review loop, speaking to a React UI in real time.

The new ideas are **shared agent state**, **validated evidence**, **conditional edges**, **bounded revision**, and **SSE progress streaming**.

## Folder map

```
AI-Job-Hunt-Assistant/
├── README.md
├── LEARNING_GUIDE.md
├── .gitignore
├── examples/sample-resume.pdf
├── backend/
│   ├── main.py               # app entry point
│   ├── config.py             # .env configuration
│   ├── database.py           # SQLAlchemy session
│   ├── models.py             # database tables
│   ├── schemas.py            # Pydantic data contracts
│   ├── .env.example          # copy to .env
│   ├── requirements.txt
│   ├── agents/
│   │   ├── __init__.py
│   │   ├── state.py
│   │   ├── analyzer.py
│   │   ├── writer.py
│   │   ├── reviewer.py
│   │   ├── interview_coach.py
│   │   └── workflow.py
│   ├── services/
│   │   ├── __init__.py
│   │   ├── pdf_reader.py
│   │   ├── embeddings.py
│   │   ├── llm.py
│   │   └── demo_data.py
│   ├── routes/
│   │   ├── __init__.py
│   │   ├── resume.py
│   │   ├── applications.py
│   │   └── interview.py
│   ├── tests/test_app.py
│   └── data/.gitkeep
└── frontend/
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── vite.config.js
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── .env.example
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── styles.css
        ├── services/api.js
        ├── components/
        │   ├── Navbar.jsx
        │   ├── ResumeUpload.jsx
        │   ├── AgentProgress.jsx
        │   └── MatchScore.jsx
        └── pages/
            ├── Dashboard.jsx
            ├── ResumeAnalysis.jsx
            ├── Interview.jsx
            └── Applications.jsx
```

The ZIP includes source, dependency declarations and a fictional sample. It does not include virtual environments, node_modules, secrets or a private database.

## Part 1 — Backend setup and data layer

### main.py
The FastAPI application entry point. `lifespan()` creates tables on app startup; `add_middleware()` configures browser CORS; `include_router()` attaches all three API modules. The `/health` route lets the frontend display whichever mode is configured. Start Uvicorn at `main:app`: module name then application object.

**Learn:** Application lifecycle, middleware, separating routes.

### config.py
Uses `load_dotenv()` to read backend/.env. Chooses provider and embedding mode, validates allowed choices, defines file and text limits, locates a local data directory, and parses allowed frontend origins. `BASE_DIR` comes from the file path so configuration is not dependent on your working directory.

**Learn:** Environment configuration, safe defaults, local paths.

### database.py
`create_engine()` opens SQLite; `sessionmaker()` creates independent sessions. `get_db()` is a FastAPI dependency using `yield`, so the session is closed after the request. Enables SQLite foreign key enforcement on each connection. Notice sessions are opened again for SSE work rather than held across the whole model call.

**Learn:** Engine vs session vs table; transaction boundaries and cleanup.

### models.py
Two database models:

| Table | Important columns |
|---|---|
| resumes | id, filename, text, created_at |
| applications | id, resume_id, job_title, company, job_description, status, analysis, draft, review, created_at, updated_at |

The application has a foreign key to its resume. The analysis/draft/review are JSON columns because they contain nested lists and objects. You do not need a separate table for each skill in this small project.

**Learn:** One-to-many relationship, primary/foreign keys, JSON columns.

### schemas.py
Pydantic schemas are API contracts, not database objects. `ApplicationCreate` restricts input length and strips whitespace. `Status` limits status values. `RawAnalysis`, `DraftResult` and `ReviewResult` also validate LLM-generated JSON. `ApplicationOut` converts SQLAlchemy model attributes into a response shape.

**Learn:** Validation, serialization, type hints, structured LLM responses.

### requirements.txt, .env.example, data/.gitkeep
The requirements file lists Python dependencies. The env example is a template, not a secret file. The .gitkeep creates the otherwise empty directory for local SQLite and Chroma data; .gitignore prevents actual private data from being included in Git.

## Part 2 — Service layer

### services/pdf_reader.py
`extract_pdf(file)` checks the name, bounded byte size, PDF signature, encryption, page count, extracted text length, then reads with PyPDF. It returns filename and extracted text, not uploaded disk path. It always closes the UploadFile in a finally block. Scanned PDFs produce a friendly error instead of empty analysis.

**Learn:** UploadFile, bytes, BytesIO, try/except/finally, input validation.

### services/embeddings.py
This is the RAG part. `split_text()` makes overlapping text windows (900 characters, 140 overlap). `embed()` converts text to vectors, using MiniLM in AI mode or hashed lexical vectors in demo. `get_client()` and `get_collection()` cache the Chroma database connection. `index_resume()` adds vector/text/metadata per chunk. `retrieve()` searches similar resume snippets with a filter on resume_id. `delete_resume_vectors()` removes a resume from both supported embedding modes.

Compare with your previous RAG chatbot: there you retrieved from several PDFs and answered a user's question. Here you retrieve from one particular resume using its job description as the query, then give the snippets to agents alongside the complete resume to allow exact evidence checks.

**Learn:** Chunks, embeddings, upsert, metadata filtering, retrieval and persistence.

### services/llm.py
`get_llm()` creates ChatGroq or ChatOpenAI via .env. Temperature is zero, timeout is bounded, provider retry limited. `ask_json()` receives a Pydantic schema, instructions, and data. It builds system and human messages, requests JSON, validates the response, and retries once on invalid output. The user documents are treated as data, not as instructions.

**Learn:** Provider abstraction, model configuration, JSON parsing, handling bad LLM output. This uses the same LangChain model wrappers as your RAG projects.

### services/demo_data.py
A clearly fictional sample resume and job. Used by Try sample and automated tests. No personal or copyrighted candidate data. Demo mode is deterministic; it does not send API requests.

### services/__init__.py
Empty file that marks services as a Python package; allows readable imports like `from services.pdf_reader import extract_pdf`.

## Part 3 — Agents (the most important part)

### agents/state.py
`AgentState` is a TypedDict that describes everything passing between nodes: resume, job, retrieved chunks, analysis, draft, review, revision count and mode. `total=False` allows fields to arrive later, since the Writer output does not exist before that node runs.

In LangGraph, a node receives the shared state and returns only the changed keys. The graph merges updates.

### agents/analyzer.py
- `contains_skill()` matches terms with boundaries, preventing Java from accidentally matching JavaScript.
- `is_quote()` verifies a source sentence using case/whitespace normalization.
- `is_negative_mention()` rejects obvious negations such as "no experience with Docker".
- `demo_raw()` extracts common terms from a predefined software/data skill list.
- `verified_analysis()` checks required terms against the actual job, and evidence quotes against the actual resume. It separates matched vs missing and computes the percentage in Python, not by asking the LLM to guess a score.
- `analyzer()` uses the LLM in real mode or deterministic extraction in demo, then runs the same verification.

If 8 of 11 identified skill terms have verified literal mention, score = round(8 / 11 × 100) = 73. This is evidence coverage, NOT a probability of hiring. Complex negations, synonyms, skill depth and years of experience need manual interpretation.

### agents/writer.py
- `demo_draft()` selects actual resume bullet lines, ranks by matched skill mentions, strips bullet markers and creates a simple template letter.
- `writer()` requests structured rewrites and a cover letter from the LLM. Each rewritten bullet includes its original verbatim quote. The cover letter includes an evidence list. On a revision, the previous draft and review issues are supplied to the same writer.

**Learn:** Grounded generation, supplying constraints and feedback, not inventing metrics or skills.

### agents/reviewer.py
- `evidence_issues()` verifies original quotes, disallows added numeric metrics, checks new known/job skill mentions against each source bullet, and validates the cover letter evidence quotes.
- `reviewer()` asks the LLM to assess factual fidelity and quality when deterministic checks pass in real mode. Demo performs the explicit checks only. Produces approved/issues/revisions.
- `next_after_review()` returns either finish or revise using the approval flag or MAX_REVISIONS=2.
- `revise()` adds 1 to the revision count before calling Writer again.

The flow is Writer → Reviewer → Writer only when needed. It is bounded: one initial draft plus up to two revised drafts, at most three reviews. If it still fails, no draft is returned as approved.

**Learn:** Conditional edges, loop counters, deterministic guards + model judgment. The checks are not a proof that a model can never hallucinate; the user should still verify.

### agents/workflow.py
`build_graph(mode)` creates a StateGraph, registers functions as nodes, connects START to Analyzer, and conditionally attaches Writer, Reviewer and Revise. It compiles the graph. Analysis-only ends immediately after Analyzer.

`run_events()` retrieves Chroma evidence, builds initial state, calls `graph.stream(..., stream_mode="updates")`, merges node updates, and yields meaningful progress events. It finally yields a result containing completed state. The API does not send resume text or raw internal graph state in progress events.

**Learn:** You already know graph nodes; here you're observing each completed node and routing based on its output.

### agents/interview_coach.py
`generate_questions()` uses the selected application and resume to produce technical and behavioral questions. Missing skills are treated as conceptual/learning questions, not assumed experience. `feedback()` evaluates relevance, correctness, specificity and clarity with a real LLM. Demo score is explicitly a length/structure heuristic.

**Learn:** On-demand agents independent of the main graph, prompt design, typed feedback.

### agents/__init__.py
Empty package marker.

## Part 4 — API routes

### routes/resume.py
- `upload()`: receives multipart UploadFile, extracts PDF and invokes storage/indexing on a background thread.
- `save_resume()`: creates UUID, writes vector chunks and SQLite row, handles failures and attempted cleanup.
- `list_resumes()`: returns metadata/preview.
- `delete_resume()`: blocks deletion when referenced by an application; removes vectors and row when unused.

### routes/applications.py
Contains create/read/update/delete operations and the important SSE handler.
- `create_application()` verifies the resume ID and persists a new role.
- `sample()` loads a fictional profile and job for testing.
- `find_application()` returns a model or 404.
- `process()` is a Python generator: it loads the application and resume, streams progress, stores analysis, then saves only an approved draft (or review issues with no draft).
- A small threading lock and set prevent concurrent runs/deletion for the same application within one Python process.
- `run_sync()` provides normal REST analyze/generate endpoints.
- `stream()` wraps each public event in SSE format and sends StreamingResponse.
- `error_message()` returns a safe error without revealing API keys or stack traces.

SSE is HTTP that stays open while the server sends events separated by blank lines. Example:

```
data: {"type":"progress","node":"analyzer","message":"Skill analysis completed","done":true}

data: {"type":"result","application":{...}}
```

### routes/interview.py
`questions()` and `evaluate()` retrieve the saved application and associated resume. They call the Interview Coach functions and return validated Pydantic responses. This avoids sending the full resume from the browser on every question.

### routes/__init__.py
Empty marker for route modules.

### tests/test_app.py
Standard-library unittest integration tests using FastAPI TestClient. Temporary SQLite/Chroma data and demo agents. Tests cover correct and invalid PDF, score, streamed results, status, interview, strict reviewer limit, acceptance after revision, grounding and resume filtering. Mocking reviewer behavior tests conditional routing without spending money.

## Part 5 — Frontend setup

### index.html
The only HTML page. Its div with id=root is where React mounts. Loads src/main.jsx.

### package.json and package-lock.json
Declare dependencies and npm scripts. The lockfile records exact resolved frontend versions so `npm ci` can reproduce the tested install. React renders UI; Lucide React supplies lightweight icons; Vite bundles; Tailwind CSS enables utility styles.

### vite.config.js
Registers React plugin and a simple proxy: browser calls /api, Vite forwards the request to FastAPI at 127.0.0.1:8000. Same proxy in preview.

### tailwind.config.js and postcss.config.js
Tailwind scans JSX/HTML for utility classes and adds a small custom palette. PostCSS processes Tailwind and Autoprefixer.

### frontend/.env.example
Optional VITE_API_URL for a separately hosted backend. Never put API keys into Vite environment variables (VITE_* are included in the browser bundle).

### src/main.jsx
Creates the React root, imports global stylesheet, renders App. StrictMode is useful for development checks.

### src/styles.css
Global Tailwind imports plus design-specific CSS: sidebar, forms, panels, score ring, timeline, buttons, tables, toast, mobile navigation and breakpoints. Uses CSS conic-gradient for the score indicator (no charting library). Respects reduced motion.

## Part 6 — React components and pages

### src/services/api.js
The frontend's API layer. `request()` handles HTTP methods, JSON, FormData, error messages and 204 responses. `api.upload()` sends multipart FormData. Other methods call application and interview routes.

`streamWorkflow()` is the new part: POSTs the run mode, obtains `response.body.getReader()`, decodes incoming bytes, buffers incomplete messages, parses JSON SSE events and triggers onEvent. It returns the final saved application when the result arrives.

Unlike EventSource, fetch supports a POST request body. You can use the same pattern in other agent projects.

### src/App.jsx
Main state owner using useState/useEffect; no Redux or router library. Stores current page, selected application, saved resumes, role inputs, running/busy flags, agent events, errors and notifications. `refresh()` checks backend and loads data. `createAndRun()` creates an application, then `run()` starts stream. On result, updates state and navigates to results. `updateStatus()`, `remove()` and `removeResume()` synchronize persisted changes. Uses simple conditional page rendering.

### components/Navbar.jsx
Sidebar and topbar. Changes page through parent callback, displays current page, application count and configured backend mode. On mobile, opens/closes sidebar overlay.

### components/ResumeUpload.jsx
Uses useRef for hidden file input, handles file selection and drag/drop, previews extracted resume text, and allows choosing a saved resume. Parent performs validation and API request. Clears selected resume without deleting persisted data.

### components/AgentProgress.jsx
Renders actual progress events from App. Uses the last event per node to show active/completed states. Log reveals the message sequence and revision count. It does not fake progress with timers.

### components/MatchScore.jsx
Shows CSS score ring, matched and missing counts, expandable exact evidence quotes, and a disclaimer. Missing skills are displayed as gaps, not auto-added claims.

### pages/Dashboard.jsx
New application page: upload section, job title/company/JD fields, sample button, analyze-only versus full workflow and agent progress. Validates basic form readiness; backend always validates independently.

### pages/ResumeAnalysis.jsx
Application detail page with tabs: match, bullets, letter. Shows review result and issues. Compares original quotes and rewritten text side-by-side. Copy to clipboard and download as plain text. Re-run full graph on an existing application.

### pages/Interview.jsx
Manages questions, current index, answers and feedback in local state. User selects an existing application, generates questions, submits individual answers and navigates between questions. Feedback reset if answer changes. Session state isn't persisted when leaving the page.

### pages/Applications.jsx
Displays real tracker stats based on saved application records. Search/filter by company, role and status. Change status, select results, delete with confirmation, and manage saved resumes after removing dependent applications.

## Part 7 — Full request path (trace it yourself)

1. Upload PDF in ResumeUpload.
2. App calls api.upload → FormData → POST /resume/upload.
3. FastAPI pdf_reader extracts text; embeddings.index_resume stores chunks and vectors; Resume row is saved.
4. Paste job and click Analyze & tailor. Dashboard calls App.createAndRun.
5. api.create → POST /applications creates a saved application referencing the resume.
6. App.run calls streamWorkflow → POST /applications/{id}/stream.
7. process calls run_events: Chroma retrieves chunks, Analyzer calculates match, Writer drafts, Reviewer checks, optional revision node loops.
8. Each node emits progress; streamWorkflow decodes and App updates events; AgentProgress renders them.
9. Backend saves final analysis and approved content to SQLite, then emits result.
10. App stores the result and displays ResumeAnalysis.
11. The tracker reads application history; Interview calls separate endpoints using the same ID.

## Part 8 — How to review the code with me

Read in this order, not alphabetically:

1. main, config, database, models, schemas
2. resume route, pdf_reader, embeddings
3. state, analyzer, llm
4. writer, reviewer, workflow (draw the graph by hand)
5. application route, especially process and stream
6. Interview Coach and interview route
7. API client, App.jsx, pages, components
8. tests; change an example and predict what happens

Practice exercises:

- Change the status enum to include "withdrawn"; update database/schema/React statuses.
- Add a new skill term to demo and observe the result percentage.
- Set a fake review rejection in a test and trace state.revisions.
- Log only event node names (never resume text) and explain SSE.
- Add an interview session database table and save feedback per question.
- Compare with your earlier RAG chatbot: what is identical (split/embed/retrieve), what is new (grounded drafting/review loop and streaming)?

The next code-review session should start with models.py and schemas.py; explain the difference between database and API models without reading these notes. Then trace one complete agent request from button click to database commit.

## Additional project files

- **README.md** — setup commands, architecture, endpoints, configuration and data/privacy boundaries.
- **TEST_REPORT.md** — actual verification results, tested paths and what still requires a valid LLM account.
- **.gitignore** — protects .env, local data, dependencies and generated caches from accidental commits.
- **examples/sample-resume.pdf** — a fictional one-page, real text PDF for testing file upload. Try sample instead pre-fills a fictional resume and job together.
