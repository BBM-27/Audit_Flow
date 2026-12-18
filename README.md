# Audit Flow

Audit Flow is a desktop-ready field safety logging application for quarry, tunnel, and factory sites, backed by an Express + SQLite REST API.

## Run from source

Install dependencies:

```powershell
npm install
```

Start the backend API (`http://localhost:4000`):

```powershell
npm run server
```

In a second terminal, start the frontend (`http://localhost:5173`, proxying `/api` and `/uploads` to port `4000`):

```powershell
npm run dev
```

Or build the frontend and serve both UI and API from a single server:

```powershell
npm run build
npm start
```

## Build the Windows portable application

```powershell
npm run dist:win
```

The portable Windows executable is written to `release/Audit Flow.exe`.

## Backend Architecture

Located in `server/`:

- `server/index.js` — Express server entry point, CORS, static uploads & production `dist/` serving, health endpoint.
- `server/config.js` — Environment-configurable port, SQLite path, upload directory, MIME allowlist, and size limits.
- `server/db.js` — Built-in `node:sqlite` (`DatabaseSync`) schema migrations (WAL mode), seed data, and audit event logging.
- `server/services/ai.js` — Rule-based English/Hindi/Hinglish note extraction, safety score calculation, and heuristic PPE inspection results.
- `server/services/storage.js` — Safe base64 image/audio persistence into `server/uploads/`.
- `server/routes/` — Modular REST API routers:
  - `GET /api/health` — Server & SQLite status.
  - `GET /api/sites`, `GET /api/sites/:id`, `POST /api/sites` — Worksites & demo scenarios.
  - `GET /api/logs`, `GET /api/logs/:id`, `POST /api/logs`, `PATCH /api/logs/:id`, `DELETE /api/logs/:id`, `POST /api/logs/:id/signoff` — Safety logs CRUD with filtering and supervisor sign-off.
  - `POST /api/sync` — Idempotent batch sync for the frontend offline queue (keyed by `clientId`).
  - `GET /api/dashboard/summary`, `GET /api/dashboard/trends` — Live aggregated KPIs and site/daily breakdowns.
  - `GET /api/alerts`, `POST /api/alerts`, `PATCH /api/alerts/:id/ack` — Automated and manual hazard alerts with acknowledgement.
  - `GET /api/audits`, `GET /api/audits/export?format=json|csv`, `GET /api/audits/:id/export` — Audit vault listing, JSON/CSV export, and event trail.
  - `POST /api/ai/extract`, `POST /api/ai/transcribe`, `POST /api/ai/ppe-inspect`, `POST /api/uploads/photo` — Note extraction, voice/photo upload, and simulated PPE detection.

## Notes

Live speech-to-text, ML-based PPE computer vision, SMS/WhatsApp delivery, and regulatory certification require separately configured external services; this local backend ships with deterministic rule-based extraction and heuristic PPE demo outputs so it runs cleanly out of the box with zero API keys.
