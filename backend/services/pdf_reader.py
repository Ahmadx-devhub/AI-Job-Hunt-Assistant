"""Read text PDFs safely, without keeping the original file."""
from io import BytesIO
from pathlib import Path
from fastapi import HTTPException, UploadFile
from pypdf import PdfReader
from config import MAX_UPLOAD_BYTES, MAX_RESUME_CHARS


async def extract_pdf(file: UploadFile) -> tuple[str, str]:
    filename = Path((file.filename or "").replace("\\", "/")).name[:180]
    try:
        if not filename.lower().endswith(".pdf"):
            raise HTTPException(400, "Please select a PDF file.")
        data = await file.read(MAX_UPLOAD_BYTES + 1)
        if len(data) > MAX_UPLOAD_BYTES:
            raise HTTPException(413, "PDF must be 5 MB or smaller.")
        if not data.startswith(b"%PDF-"):
            raise HTTPException(400, "The uploaded file is not a valid PDF.")
        try:
            reader = PdfReader(BytesIO(data))
            if reader.is_encrypted:
                raise HTTPException(400, "Password-protected PDFs are not supported.")
            if len(reader.pages) > 30:
                raise HTTPException(400, "Resumes must contain at most 30 pages.")
            text = "\n\n".join(page.extract_text() or "" for page in reader.pages).strip()
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(400, "Unable to read that PDF. Try exporting it again.")
        if len(text) < 30:
            raise HTTPException(400, "No readable text found. Use a text-based PDF (OCR is not included).")
        if len(text) > MAX_RESUME_CHARS:
            raise HTTPException(400, "Resume text is too long. Use a shorter PDF.")
        return filename, text
    finally:
        await file.close()
