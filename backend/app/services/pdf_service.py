import re
import uuid
from dataclasses import dataclass
from pathlib import Path

import fitz
from werkzeug.utils import secure_filename

PDF_MAGIC_PREFIX = b"%PDF-"
MAX_FILENAME_LENGTH = 200


class PDFValidationError(Exception):
    """Raised when an uploaded PDF fails validation or parsing."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class ParsedPDFResult:
    """Result of validating and extracting text from an uploaded PDF."""

    original_file_name: str
    stored_file_name: str
    file_size: int
    page_count: int
    extracted_text: str
    is_scanned: bool


def sanitize_display_filename(raw_filename: str | None) -> str:
    """Sanitize a client-supplied filename for display purposes only."""
    base_name = Path(raw_filename or "").name
    cleaned = secure_filename(base_name)
    if not cleaned:
        cleaned = "resume.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned = f"{cleaned}.pdf"
    if len(cleaned) > MAX_FILENAME_LENGTH:
        stem = cleaned[:-4][: MAX_FILENAME_LENGTH - 4]
        cleaned = f"{stem}.pdf"
    return cleaned


def validate_and_extract_pdf(
    raw_filename: str | None,
    file_bytes: bytes,
    max_size_bytes: int,
) -> ParsedPDFResult:
    """Validate an uploaded PDF file and extract plain text using PyMuPDF."""
    if not raw_filename or not raw_filename.strip():
        raise PDFValidationError("A PDF file name is required.", status_code=400)

    if Path(raw_filename.strip()).suffix.lower() != ".pdf":
        raise PDFValidationError("Only PDF files (.pdf) are allowed.", status_code=400)

    file_size = len(file_bytes)
    if file_size == 0:
        raise PDFValidationError("The uploaded file is empty.", status_code=400)

    if file_size > max_size_bytes:
        raise PDFValidationError(
            "Uploaded file exceeds the 5 MB size limit.",
            status_code=413,
        )

    if not file_bytes.lstrip().startswith(PDF_MAGIC_PREFIX):
        raise PDFValidationError(
            "Invalid file format. Uploaded file is not a valid PDF.",
            status_code=400,
        )

    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        raise PDFValidationError(
            "The uploaded PDF file appears corrupted or unreadable.",
            status_code=400,
        ) from exc

    try:
        if doc.is_encrypted:
            raise PDFValidationError(
                "Password-protected PDFs are not supported. Please upload an unlocked PDF.",
                status_code=400,
            )

        page_count = doc.page_count
        if page_count == 0:
            raise PDFValidationError(
                "The uploaded PDF is empty and contains no pages.",
                status_code=400,
            )

        page_texts: list[str] = []
        image_count = 0
        for page in doc:
            page_texts.append(page.get_text("text") or "")
            image_count += len(page.get_images())
    except PDFValidationError:
        raise
    except Exception as exc:
        raise PDFValidationError(
            "Failed to read content from the uploaded PDF.",
            status_code=400,
        ) from exc
    finally:
        doc.close()

    normalized_pages = [re.sub(r"\n{3,}", "\n\n", txt.strip()) for txt in page_texts if txt.strip()]
    extracted_text = "\n\n".join(normalized_pages).strip()

    if not extracted_text:
        if image_count == 0:
            raise PDFValidationError(
                "The uploaded PDF is empty and contains no extractable text or content.",
                status_code=400,
            )
        is_scanned = True
    else:
        is_scanned = False

    return ParsedPDFResult(
        original_file_name=sanitize_display_filename(raw_filename),
        stored_file_name=f"{uuid.uuid4().hex}.pdf",
        file_size=file_size,
        page_count=page_count,
        extracted_text=extracted_text,
        is_scanned=is_scanned,
    )


def resolve_safe_upload_path(upload_folder: str, stored_file_name: str) -> Path:
    """Resolve a server-generated filename safely inside the configured upload folder."""
    if not re.fullmatch(r"[a-f0-9]{32}\.pdf", stored_file_name):
        raise ValueError("Invalid stored file identifier.")

    root = Path(upload_folder).resolve()
    root.mkdir(parents=True, exist_ok=True)
    target = (root / stored_file_name).resolve()

    if not target.is_relative_to(root) or target.parent != root:
        raise ValueError("Resolved upload path escapes the upload directory.")

    return target


def save_pdf_to_disk(upload_folder: str, stored_file_name: str, file_bytes: bytes) -> Path:
    """Persist validated PDF bytes safely inside the upload directory."""
    target = resolve_safe_upload_path(upload_folder, stored_file_name)
    target.write_bytes(file_bytes)
    return target


def delete_pdf_from_disk(upload_folder: str, stored_file_name: str) -> None:
    """Safely delete an uploaded PDF file from disk if it exists."""
    target = resolve_safe_upload_path(upload_folder, stored_file_name)
    target.unlink(missing_ok=True)
