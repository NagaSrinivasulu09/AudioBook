import io
import logging
import re
from dataclasses import dataclass

import fitz  # PyMuPDF

logger = logging.getLogger("pdf2audio.pdf")


@dataclass
class ExtractionResult:
    text: str
    page_count: int
    word_count: int
    ocr_used: bool


def _clean_text(raw: str) -> str:
    # Normalize line endings and collapse excessive blank lines
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    # Rejoin hyphenated line breaks common in PDFs
    text = re.sub(r"(\w)-\n(\w)", r"\1\2", text)
    # Collapse 3+ newlines into 2
    text = re.sub(r"\n{3,}", "\n\n", text)
    # Collapse runs of spaces/tabs
    text = re.sub(r"[ \t]{2,}", " ", text)
    return text.strip()


def _ocr_page(page: fitz.Page) -> str:
    """Render a PDF page to an image and run Tesseract OCR."""
    try:
        import pytesseract
        from PIL import Image

        pix = page.get_pixmap(dpi=220)
        img = Image.open(io.BytesIO(pix.tobytes("png")))
        return pytesseract.image_to_string(img)
    except Exception as exc:
        logger.warning("OCR skipped/failed on page %s: %s", page.number + 1, exc)
        return ""


def extract_text_from_pdf(pdf_bytes: bytes) -> ExtractionResult:
    """Extract text from PDF bytes using PyMuPDF, falling back to Tesseract OCR on scanned pages."""
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    page_texts: list[str] = []
    ocr_used = False

    try:
        page_count = len(doc)
        for page in doc:
            text = page.get_text("text").strip()
            if len(text) < 25:
                ocr_text = _ocr_page(page).strip()
                if ocr_text:
                    text = ocr_text
                    ocr_used = True
            if text:
                page_texts.append(text)
    finally:
        doc.close()

    combined = _clean_text("\n\n".join(page_texts))
    words = len(combined.split()) if combined else 0
    return ExtractionResult(
        text=combined,
        page_count=page_count,
        word_count=words,
        ocr_used=ocr_used,
    )
