# PDF2Audio

Production-oriented PDF to Audiobook web application built with **FastAPI**, **SQLAlchemy 2.0**, **Celery**, **PyMuPDF + Tesseract OCR**, **Edge TTS**, and **React + TypeScript + Tailwind CSS**.

## Quick Local Run (Zero-Dependency Dev Mode)

### 1. Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```
- Uses SQLite (`pdf2audio.db`) and local file storage (`./storage`) by default when `.env` is not overridden.
- If Redis/Celery is not running locally, document conversion automatically falls back to FastAPI `BackgroundTasks` so you can upload and convert PDFs immediately.

### 2. Frontend (React + Vite)
```powershell
cd frontend
npm run dev
```
Open http://localhost:5173 (Vite proxies `/api/*` to `http://localhost:8000`).

## Running Tests

### Backend (Pytest + HTTPX)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend (Vitest + React Testing Library & TypeScript Build)
```powershell
cd frontend
npm test
npm run build
```

## Full Stack with Docker Compose
```bash
docker compose up --build
```
Starts PostgreSQL, Redis, FastAPI backend, Celery worker (with FFmpeg & Tesseract OCR), and Nginx-served frontend.



// backend url 
 https://audiobook-yftv.onrender.com
