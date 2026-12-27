import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.deps import get_current_user, require_csrf
from app.db.session import get_db
from app.models.document import AudioJob, Document, DocumentStatus, ListeningProgress
from app.models.user import User
from app.schemas.document import (
    DocumentDetail,
    DocumentSummary,
    ListeningProgressResponse,
    ListeningProgressUpdate,
)
from app.services.storage import get_storage_service
from app.services.tts.registry import list_all_voices
from app.workers.tasks import enqueue_document_processing

router = APIRouter(prefix="/documents", tags=["documents"])


def _get_user_document(db: Session, document_id: str, user: User) -> Document:
    doc = db.scalar(
        select(Document)
        .options(joinedload(Document.listening_progress))
        .where(Document.id == document_id, Document.user_id == user.id)
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return doc


@router.get("", response_model=list[DocumentSummary])
def list_documents(
    q: str | None = None,
    status_filter: DocumentStatus | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[DocumentSummary]:
    stmt = (
        select(Document)
        .options(joinedload(Document.listening_progress))
        .where(Document.user_id == current_user.id)
        .order_by(Document.created_at.desc())
    )
    if status_filter:
        stmt = stmt.where(Document.status == status_filter)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(Document.title.ilike(pattern))

    docs = db.scalars(stmt).all()
    return [DocumentSummary.model_validate(d) for d in docs]


@router.post(
    "/upload",
    response_model=DocumentSummary,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    tts_voice: str = Form(default="en-US-AriaNeural"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentSummary:
    settings = get_settings()

    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files are supported.",
        )

    valid_voices = {v.id: v.provider for v in list_all_voices()}
    if tts_voice not in valid_voices:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected voice is not supported.",
        )

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"PDF exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )
    if not content.startswith(b"%PDF"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid PDF file header.",
        )

    doc_id = str(uuid.uuid4())
    clean_title = (title or Path(file.filename).stem).strip()[:255] or "Untitled Document"
    pdf_key = f"users/{current_user.id}/pdfs/{doc_id}.pdf"

    storage = get_storage_service()
    storage.save_bytes(pdf_key, content, content_type="application/pdf")

    doc = Document(
        id=doc_id,
        user_id=current_user.id,
        title=clean_title,
        original_filename=Path(file.filename).name[:255],
        pdf_storage_key=pdf_key,
        file_size_bytes=len(content),
        tts_provider=valid_voices[tts_voice],
        tts_voice=tts_voice,
        status=DocumentStatus.UPLOADED,
        progress_percent=5,
    )
    db.add(doc)

    job = AudioJob(document_id=doc_id, status="queued")
    db.add(job)
    db.commit()

    task_id = enqueue_document_processing(doc_id, background_tasks=background_tasks)
    if task_id:
        job.celery_task_id = task_id
        db.commit()

    db.refresh(doc)
    return DocumentSummary.model_validate(doc)


@router.get("/{document_id}", response_model=DocumentDetail)
def get_document(
    document_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentDetail:
    doc = _get_user_document(db, document_id, current_user)
    return DocumentDetail.model_validate(doc)


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
def delete_document(
    document_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    doc = _get_user_document(db, document_id, current_user)
    storage = get_storage_service()
    storage.delete(doc.pdf_storage_key)
    if doc.audio_storage_key:
        storage.delete(doc.audio_storage_key)
    db.delete(doc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{document_id}/audio")
def stream_or_download_audio(
    document_id: str,
    download: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = _get_user_document(db, document_id, current_user)
    if not doc.audio_storage_key or (
        doc.status != DocumentStatus.READY and doc.progress_percent < 25
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Audio is not ready yet.",
        )

    storage = get_storage_service()
    safe_name = "".join(c if c.isalnum() or c in (" ", "-", "_") else "_" for c in doc.title).strip()
    filename = f"{safe_name or 'audiobook'}.mp3"

    local_path = storage.get_local_path(doc.audio_storage_key)
    if local_path is not None:
        headers = {}
        if download:
            headers["Content-Disposition"] = f'attachment; filename="{filename}"'
        return FileResponse(
            path=str(local_path),
            media_type="audio/mpeg",
            headers=headers,
        )

    audio_bytes = storage.read_bytes(doc.audio_storage_key)
    disposition = "attachment" if download else "inline"
    return StreamingResponse(
        iter([audio_bytes]),
        media_type="audio/mpeg",
        headers={
            "Content-Disposition": f'{disposition}; filename="{filename}"',
            "Accept-Ranges": "bytes",
        },
    )


@router.put(
    "/{document_id}/progress",
    response_model=ListeningProgressResponse,
    dependencies=[Depends(require_csrf)],
)
def update_listening_progress(
    document_id: str,
    payload: ListeningProgressUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ListeningProgressResponse:
    doc = _get_user_document(db, document_id, current_user)
    progress = db.scalar(
        select(ListeningProgress).where(
            ListeningProgress.document_id == doc.id,
            ListeningProgress.user_id == current_user.id,
        )
    )
    if not progress:
        progress = ListeningProgress(
            user_id=current_user.id,
            document_id=doc.id,
        )
        db.add(progress)

    progress.position_seconds = payload.position_seconds
    progress.playback_rate = payload.playback_rate
    progress.completed = payload.completed
    progress.last_listened_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(progress)
    return ListeningProgressResponse.model_validate(progress)
