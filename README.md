# HomeVault 🔐☁️

HomeVault is a self-hosted, zero-knowledge cloud drive built with FastAPI. Files, names, and metadata are encrypted in the browser before upload. You control the keys.

## Highlights ✨

- Zero-knowledge encryption (client-side keys)
- Folder locks with secondary passwords
- Multi-file + folder uploads
- Media previews (images, video, PDF, text)
- Admin dashboard for user resets

## Quick Start (Docker) 🚀

1) Copy `.env.example` → `.env` and set `SECRET_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`.

2) Start services:

```bash
docker-compose up -d --build
```

3) Initialize the database:

```bash
docker-compose exec api sh -lc "PYTHONPATH=. python scripts/init_db.py"
```

Open:
- `http://localhost:8000/app` (Vault UI)
- `http://localhost:8000/docs` (API docs)

## Local Setup (venv) 🧰

1) Create and activate a venv:

```bash
python -m venv .venv
. .venv/bin/activate
```

2) Install dependencies:

```bash
pip install -r requirements.txt
```

3) Copy `.env.example` → `.env` and fill in:

- `SECRET_KEY`
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD`
- `DATABASE_URL` (point to your local Postgres)
- `REDIS_URL` (if used)

4) Init DB + run:

```bash
python scripts/init_db.py
uvicorn app.main:app --reload
```

## Setup Guide (Step by Step) ✅

1) **Install Docker Desktop** (recommended)
2) **Clone the repo**
3) **Create `.env`** from `.env.example`
4) **Start containers**
5) **Run `init_db.py`**
6) **Open the UI** at `/app`
7) **Register a user** and save your recovery key

## FAQ ❓

**Q: Who can see my files?**  
A: Only you. Encryption happens in your browser, and keys never leave your device.

**Q: What happens if I lose my password?**  
A: Use your recovery key (shown at account creation). Save it somewhere safe.

**Q: Can the admin reset my password?**  
A: Yes, but it only resets login credentials. Your encrypted data still requires your recovery key to decrypt.

**Q: Why is the database required?**  
A: It stores encrypted metadata (names, structure, keys), users, and permissions.

**Q: Where are files stored?**  
A: Encrypted blobs are saved under `storage/` by default.

## Notes 📝

- Admin account is created from `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `scripts/init_db.py`.
- Client-side encryption uses PBKDF2 + AES-GCM in the browser.
- This is a scaffold: sharing, sync, and chunked uploads can be added later.
