# HomeVault

HomeVault is a Python-based, self-hosted encrypted storage platform. This repository now includes a zero-knowledge web UI with client-side encryption, folder locks, and media previews.

## Quick start (Docker)

1. Copy `.env.example` to `.env` and set `SECRET_KEY` and admin credentials.
2. Build and run services:

```bash
docker-compose up --build
```

3. Initialize the database:

```bash
python scripts/init_db.py
```

Open `http://localhost:8000` for the landing page and `http://localhost:8000/app` for the vault UI.

## Local dev (venv)

```bash
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python scripts/init_db.py
uvicorn app.main:app --reload
```

## Notes

- Admin account is created from `ADMIN_USERNAME` and `ADMIN_PASSWORD` on `scripts/init_db.py`.
- Client-side encryption uses user-derived keys and recovery keys in the browser.
- This scaffold stores encrypted blobs on disk; chunked uploads and sharing are planned.
