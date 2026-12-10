web: uvicorn backend.server:app --host 0.0.0.0 --port ${PORT:-8000}
worker: python backend/cie/worker.py --schedule
