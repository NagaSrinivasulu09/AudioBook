from pathlib import Path
from unittest.mock import AsyncMock, patch

import fitz

from app.services.pdf_extractor import extract_text_from_pdf
from app.services.tts.base import split_text_into_chunks


def _make_sample_pdf_bytes(text: str = "Hello world from PDF2Audio.") -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def test_pdf_extraction_and_chunking():
    pdf_bytes = _make_sample_pdf_bytes("Chapter One. This is a test document for audio conversion.")
    result = extract_text_from_pdf(pdf_bytes)
    assert result.page_count == 1
    assert "Chapter One" in result.text
    assert result.word_count >= 8

    chunks = split_text_into_chunks("Sentence one. " * 40, max_chars=120)
    assert len(chunks) > 1
    assert all(len(c) <= 120 for c in chunks)


def test_upload_list_progress_and_delete_document(client):
    # Sign up & log in
    client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": "Alan Turing",
            "email": "alan@example.com",
            "password": "enigma-breaker-1940",
            "confirm_password": "enigma-breaker-1940",
            "accept_terms": True,
        },
    )
    client.post(
        "/api/v1/auth/login",
        json={"email": "alan@example.com", "password": "enigma-breaker-1940"},
    )
    csrf = client.cookies.get("pdf2audio_csrf")

    async def fake_synth(self, text: str, voice_id: str, output_path: Path) -> Path:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        # Minimal valid-looking MP3 frame bytes for test
        output_path.write_bytes(b"\xff\xfb\x90\x00" + b"\x00" * 128)
        return output_path

    pdf_bytes = _make_sample_pdf_bytes("Computing machinery and intelligence.")

    with patch(
        "app.services.tts.edge_tts_provider.EdgeTTSProvider.synthesize_to_file",
        new=fake_synth,
    ):
        up = client.post(
            "/api/v1/documents/upload",
            headers={"X-CSRF-Token": csrf},
            files={"file": ("paper.pdf", pdf_bytes, "application/pdf")},
            data={"title": "Computing Machinery", "tts_voice": "en-US-AriaNeural"},
        )
    assert up.status_code == 201
    doc_id = up.json()["id"]

    # List documents
    listed = client.get("/api/v1/documents")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["title"] == "Computing Machinery"
    assert listed.json()[0]["status"] == "ready"

    # Update listening progress
    prog = client.put(
        f"/api/v1/documents/{doc_id}/progress",
        headers={"X-CSRF-Token": csrf},
        json={"position_seconds": 42.5, "playback_rate": 1.25, "completed": False},
    )
    assert prog.status_code == 200
    assert prog.json()["position_seconds"] == 42.5
    assert prog.json()["playback_rate"] == 1.25

    # Stream audio
    audio = client.get(f"/api/v1/documents/{doc_id}/audio")
    assert audio.status_code == 200
    assert audio.headers["content-type"] == "audio/mpeg"

    # Delete document
    deleted = client.delete(
        f"/api/v1/documents/{doc_id}",
        headers={"X-CSRF-Token": csrf},
    )
    assert deleted.status_code == 204
