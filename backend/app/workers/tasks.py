import asyncio
import logging
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from fastapi import BackgroundTasks
from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.document import AudioJob, Document, DocumentStatus
from app.services.audio_processor import merge_mp3_chunks
from app.services.pdf_extractor import extract_text_from_pdf
from app.services.storage import get_storage_service
from app.services.tts.base import split_text_into_chunks
from app.services.tts.registry import get_tts_provider
from app.workers.celery_app import celery_app

logger = logging.getLogger("pdf2audio.worker")


async def _synthesize_chunk_with_retry(
    provider,
    chunk_text: str,
    voice_id: str,
    out_path: Path,
    semaphore: asyncio.Semaphore,
    max_attempts: int = 3,
) -> Path | None:
    """Synthesize a single chunk with bounded concurrency, timeout, and retries."""
    if not any(ch.isalnum() for ch in chunk_text):
        return None

    async with semaphore:
        for attempt in range(1, max_attempts + 1):
            try:
                await asyncio.wait_for(
                    provider.synthesize_to_file(chunk_text, voice_id, out_path),
                    timeout=60.0,
                )
                if out_path.exists() and out_path.stat().st_size > 0:
                    return out_path
                return None
            except Exception as exc:
                if "NoAudioReceived" in type(exc).__name__ or "No audio was received" in str(exc):
                    logger.warning("Skipping chunk with no speakable audio: %s", exc)
                    return None
                if attempt == max_attempts:
                    raise
                delay = attempt * 1.5
                logger.warning(
                    "TTS chunk attempt %d/%d failed (%s); retrying in %.1fs",
                    attempt,
                    max_attempts,
                    exc,
                    delay,
                )
                await asyncio.sleep(delay)
    return None


async def _synthesize_chunks(
    chunks: list[str],
    provider_name: str,
    voice_id: str,
    temp_dir: Path,
    on_progress,
    on_partial_audio=None,
) -> list[Path]:
    provider = get_tts_provider(provider_name)
    total = len(chunks)
    semaphore = asyncio.Semaphore(5)
    completed = 0
    last_pct = 35
    last_published_idx = 0
    done_flags = [False] * total
    results: list[Path | None] = [None] * total

    async def _run_one(idx: int, chunk_text: str) -> None:
        nonlocal completed, last_pct, last_published_idx
        out_path = temp_dir / f"chunk_{idx:04d}.mp3"
        results[idx] = await _synthesize_chunk_with_retry(
            provider, chunk_text, voice_id, out_path, semaphore
        )
        done_flags[idx] = True
        completed += 1
        pct = 35 + int((completed / total) * 50)
        if pct > last_pct or completed == total:
            last_pct = pct
            logger.info("Synthesizing audio: %d/%d chunks (%d%%)", completed, total, pct)
            on_progress(pct)

        if on_partial_audio is not None:
            contiguous = 0
            while contiguous < total and done_flags[contiguous]:
                contiguous += 1
            should_publish = (
                (last_published_idx == 0 and contiguous >= 1)
                or (contiguous - last_published_idx >= 10)
            )
            if should_publish and contiguous < total:
                partial_paths = [p for p in results[:contiguous] if p is not None]
                if partial_paths:
                    last_published_idx = contiguous
                    on_partial_audio(partial_paths)

    await asyncio.gather(*(_run_one(idx, text) for idx, text in enumerate(chunks)))
    chunk_paths = [p for p in results if p is not None]
    if not chunk_paths:
        raise ValueError("No audio could be synthesized from the extracted text.")
    return chunk_paths


def run_pdf_to_audio_pipeline(document_id: str) -> None:
    """Core synchronous pipeline executed by Celery worker or local BackgroundTasks."""
    settings = get_settings()
    storage = get_storage_service()
    db = SessionLocal()

    try:
        doc = db.get(Document, document_id)
        if not doc:
            logger.error("Document %s not found for processing.", document_id)
            return

        job = db.scalar(
            select(AudioJob)
            .where(AudioJob.document_id == document_id)
            .order_by(AudioJob.created_at.desc())
        )
        if job:
            job.status = "running"
            job.started_at = datetime.now(timezone.utc)

        # 1. Extract text
        doc.status = DocumentStatus.EXTRACTING
        doc.progress_percent = 15
        db.commit()

        pdf_bytes = storage.read_bytes(doc.pdf_storage_key)
        extraction = extract_text_from_pdf(pdf_bytes)
        if not extraction.text:
            raise ValueError(
                "No readable text could be extracted from this PDF. "
                "If it is a scanned document, ensure OCR is available."
            )

        doc.extracted_text = extraction.text
        doc.page_count = extraction.page_count
        doc.word_count = extraction.word_count
        doc.ocr_used = extraction.ocr_used
        doc.progress_percent = 35
        doc.status = DocumentStatus.SYNTHESIZING
        db.commit()

        # 2. Split & synthesize TTS chunks
        chunks = split_text_into_chunks(extraction.text, max_chars=settings.TTS_CHUNK_CHAR_LIMIT)
        if not chunks:
            raise ValueError("Document text is empty after normalization.")

        audio_key = f"users/{doc.user_id}/audio/{doc.id}.mp3"

        def _update_pct(pct: int) -> None:
            doc.progress_percent = pct
            db.commit()

        with tempfile.TemporaryDirectory(prefix="pdf2audio_") as tmp:
            tmp_dir = Path(tmp)
            partial_audio_path = tmp_dir / "partial_audiobook.mp3"

            def _publish_partial_audio(partial_paths: list[Path]) -> None:
                try:
                    with partial_audio_path.open("wb") as out_f:
                        for chunk in partial_paths:
                            out_f.write(chunk.read_bytes())
                    size_bytes = partial_audio_path.stat().st_size
                    if size_bytes > 0:
                        storage.save_file(
                            audio_key, partial_audio_path, content_type="audio/mpeg"
                        )
                        doc.audio_storage_key = audio_key
                        doc.duration_seconds = round((size_bytes * 8) / 48000.0, 2)
                        db.commit()
                except Exception as exc:
                    logger.warning("Partial audio publish skipped: %s", exc)

            chunk_paths = asyncio.run(
                _synthesize_chunks(
                    chunks=chunks,
                    provider_name=doc.tts_provider,
                    voice_id=doc.tts_voice,
                    temp_dir=tmp_dir,
                    on_progress=_update_pct,
                    on_partial_audio=_publish_partial_audio,
                )
            )

            # 3. Merge audio
            doc.status = DocumentStatus.PROCESSING_AUDIO
            doc.progress_percent = 90
            db.commit()

            final_audio_path = tmp_dir / "audiobook.mp3"
            duration_seconds = merge_mp3_chunks(chunk_paths, final_audio_path)

            storage.save_file(audio_key, final_audio_path, content_type="audio/mpeg")

        doc.audio_storage_key = audio_key
        doc.duration_seconds = duration_seconds
        doc.status = DocumentStatus.READY
        doc.progress_percent = 100
        doc.error_message = None

        if job:
            job.status = "completed"
            job.completed_at = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        logger.exception("Failed processing document %s", document_id)
        doc = db.get(Document, document_id)
        if doc:
            doc.status = DocumentStatus.FAILED
            doc.error_message = str(exc)[:1000]
        job = db.scalar(
            select(AudioJob)
            .where(AudioJob.document_id == document_id)
            .order_by(AudioJob.created_at.desc())
        )
        if job:
            job.status = "failed"
            job.error_message = str(exc)[:1000]
            job.completed_at = datetime.now(timezone.utc)
        db.commit()
    finally:
        db.close()


@celery_app.task(name="pdf2audio.process_document", bind=True, max_retries=2)
def process_document_task(self, document_id: str) -> None:
    run_pdf_to_audio_pipeline(document_id)


def enqueue_document_processing(
    document_id: str, background_tasks: BackgroundTasks | None = None
) -> str | None:
    """
    Dispatch document processing to Celery when Redis is available,
    otherwise fall back to FastAPI BackgroundTasks for zero-dependency local dev.
    """
    settings = get_settings()
    if settings.ENVIRONMENT != "test":
        try:
            import redis

            r = redis.Redis.from_url(settings.CELERY_BROKER_URL, socket_connect_timeout=0.5)
            r.ping()
            async_result = process_document_task.delay(document_id)
            return async_result.id
        except Exception:
            logger.info("Redis/Celery unavailable; falling back to local BackgroundTasks.")

    if background_tasks is not None:
        background_tasks.add_task(run_pdf_to_audio_pipeline, document_id)
    return None
