# Test report

## Automated backend integration tests — 10 passed

Executed with Python 3.12 using actual FastAPI TestClient, SQLite, ChromaDB and LangGraph in a temporary directory.

| Test | Result |
|---|---|
| Analysis-only path skips Writer and Reviewer | PASS |
| Resume-specific Chroma retrieval | PASS |
| Full SSE workflow, persisted drafts/status and interview | PASS |
| Exact quote, negated skill, added numeric/skill checks | PASS |
| Health and malformed/oversized upload validation | PASS |
| Text-based PDF upload and deletion | PASS |
| Real uploaded PDF through non-stream analyze/generate | PASS |
| Reviewer approves after a revision | PASS |
| Reviewer rejects after two revisions, draft withheld | PASS |
| Invalid model JSON retries once (mocked LLM) | PASS |

Re-run: `cd backend && python -m unittest discover -s tests -v`.

## Frontend verification

- `npm run build` completed successfully.
- Chromium browser automation exercised the running React application and actual local FastAPI server:
  - Empty workspace and disabled action until valid input.
  - Real PDF upload.
  - Fictional sample prefill.
  - Full live SSE graph workflow; 73% alignment result (8 of 11 terms), approved draft.
  - Resume rewrite tab and cover-letter tab; successful text download.
  - Interview question generation and answer feedback.
  - Tracker status update persisted after reload.
  - Responsive mobile navigation without page-level horizontal overflow.
  - No browser JavaScript errors in this flow.

## Live provider verification

ChatGroq and ChatOpenAI constructors initialized using placeholder credentials, without calling the APIs. Model JSON response parsing and retry were tested through a mock. No real provider API calls were made (no credentials provided), and the MiniLM model download was not exercised. Real-LLM mode requires a valid provider key/model and either an available MiniLM download or explicit hash embedding mode.

The app is a local, single-user learning project. These tests do not establish production security, correctness of every possible LLM-generated claim, or compatibility with every scanned PDF.
