# CollabDocs

CollabDocs is a lightweight collaborative document workspace built for the Ajaia Full Stack Product Engineer assessment. It focuses on a reliable end-to-end writing, file-import, persistence, and sharing workflow without unnecessary infrastructure or paid dependencies.

## Features

- **Document creation and management**: Create, rename, open, search, delete, and organize documents from a clean dashboard.
- **Rich-text editing (TipTap)**: Paragraph text, Heading 1, Heading 2, bold, italic, underline, bullet lists, numbered lists, undo/redo, live word count, and client-side Markdown export (`.md`).
- **Resilient saving**: Debounced auto-save (900 ms) plus manual save (`Save` button or `Ctrl+S` / `Cmd+S`), with visible save states (`Saved`, `Unsaved changes`, `Saving...`, and retryable `Save failed`). Local edits stay in the editor buffer if a save request fails.
- **File upload and import**: Import `.txt` and `.md` files (UTF-8, max 1 MB) directly into new editable TipTap documents with extension, MIME type, size, empty-file, and binary-content validation.
- **Sharing and permissions**: Owner, editor, and viewer access levels enforced on both the Express backend and the React UI, with clear separation between **Owned documents** and **Shared with me**.
- **SQLite persistence**: All users, documents (stored as TipTap ProseMirror JSON), and shares persist in SQLite via `better-sqlite3` with foreign keys and cascade deletes enabled.
- **Transparent demo authentication**: Instant account switcher between seeded demo users for reviewing collaboration and permission rules.

## Demo Accounts (Mock Authentication)

> **Important**: CollabDocs uses transparent mock authentication for this assessment. Switching accounts sends an `X-Demo-User-Id` header so reviewers can test sharing and permission flows quickly. This does **not** provide production identity security, password verification, or cryptographic session protection.

Seeded accounts:

| Name | Email | User ID |
| --- | --- | --- |
| Sonu Kumar | `sonu@example.com` | `user-sonu` |
| Rahul Sharma | `rahul@example.com` | `user-rahul` |

Starter documents are seeded automatically on first launch against a fresh database:

- **Q1 Product Roadmap**: Owned by Sonu, shared with Rahul as `editor`.
- **Editorial Typography & Spacing Guidelines**: Owned by Sonu, shared with Rahul as `viewer` (demonstrates read-only lock).
- **API Review Checklist**: Owned by Rahul, shared with Sonu as `viewer`.
- **Weekly Sync Draft**: Owned by Sonu (private).

A small `app_meta` sentinel prevents deleted starter documents from reappearing on subsequent restarts.

## Supported Upload Formats

- **Allowed**: `.txt` (plain UTF-8 text) and `.md` (Markdown headings, bold, italic, `<u>` underline tags parsed safely into TipTap JSON marks, bullet lists, and ordered lists).
- **Maximum file size**: 1 MB (`1048576` bytes, configurable via `MAX_UPLOAD_BYTES`).
- **Rejected**: Executable files, scripts, PDFs, Office binaries, images, empty/whitespace-only files, non-UTF-8 content, and files containing null bytes.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, TipTap v2, Radix UI (`Dialog`, `DropdownMenu`, `Select`), Lucide icons.
- **Backend**: Node.js (>= 20), Express 4, TypeScript, Zod validation, Multer v2 (memory storage).
- **Database**: SQLite via `better-sqlite3` (WAL mode, foreign keys enabled).
- **Testing**: Vitest + Supertest with isolated temporary SQLite databases.

## Local Setup

### Prerequisites

- Node.js 20 or newer (verified locally on Node 24.21.0)
- npm 10 or newer

### Installation

```bash
npm install
```

Copy `.env.example` to `.env` if you want to customize ports, upload limits, or the SQLite path:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3001` | Port the Express server listens on (Render sets this automatically). |
| `NODE_ENV` | `development` | Runtime mode (`development`, `production`, or `test`). |
| `DATABASE_PATH` | `./data/collabdocs.sqlite` | Path to the persistent SQLite database file. Parent directories are created automatically. |
| `MAX_UPLOAD_BYTES` | `1048576` | Max upload size in bytes for `.txt` and `.md` imports (default 1 MB). |
| `CLIENT_DIST_PATH` | `./dist` | Optional path to the built Vite frontend bundle served in production. |

### Local Development

Runs both the Express API (`localhost:3001` with `tsx watch`) and Vite dev server (`localhost:5173` proxying `/api` to `3001`):

```bash
npm run dev
```

Open `http://localhost:5173`.

### Production Build & Run (Single Web Service)

```bash
npm run build
npm start
```

Open `http://localhost:3001`. The Express server serves both `/api/*` endpoints and the compiled SPA bundle in `dist/`, including client-side refresh support for `/docs/:id`.

### Typecheck & Tests

```bash
npm run typecheck
npm test
```

## API Overview

All `/api/documents` endpoints require `X-Demo-User-Id` (or `X-Demo-User-Email`).

| Method & Path | Access | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Verifies API and live SQLite connectivity (`SELECT 1`). |
| `GET /api/users` | Public | Lists seeded demo accounts for the account switcher. |
| `GET /api/documents?q=` | Active user | Returns `{ owned, shared }`, optionally filtered by title, owner, or extracted plain text. |
| `GET /api/documents/:id` | Owner / Editor / Viewer | Returns full document JSON and collaborator list. |
| `POST /api/documents` | Active user | Creates a new document. Rejects mismatched client `ownerId` with `403`. |
| `POST /api/documents/import` | Active user | Multipart upload (`file` field) converting `.txt` or `.md` into a new document. |
| `PATCH /api/documents/:id` | Owner / Editor | Updates title and/or TipTap JSON content. Rejects viewers and ownership changes with `403`. |
| `DELETE /api/documents/:id` | Owner only | Permanently deletes a document and cascades its share entries. |
| `GET /api/documents/:id/shares` | Owner / Editor / Viewer | Returns document owner and collaborator list. |
| `POST /api/documents/:id/share` | Owner only | Grants or updates `viewer` / `editor` access by demo user email. |
| `DELETE /api/documents/:id/shares/:userId` | Owner only | Revokes a collaborator's access. |

## Deploying on Render

This repository includes a [`render.yaml`](./render.yaml) Blueprint for a single Node.js web service with a persistent disk for SQLite.

1. Push this repository to GitHub (or GitLab).
2. In Render, choose **New + > Blueprint** and select the repository (or create a **Web Service** manually with the settings below):
   - **Runtime**: Node
   - **Build Command**: `npm ci --include=dev && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
   - **Persistent Disk**: Mount path `/var/data`, size `1 GB` (note: Render persistent disks require a Starter or higher web service instance).
   - **Environment Variables**:
     - `NODE_ENV=production`
     - `DATABASE_PATH=/var/data/collabdocs.sqlite`
     - `MAX_UPLOAD_BYTES=1048576`
3. Deploy and verify `https://<your-render-service>.onrender.com/api/health` returns `{"status":"ok","database":"connected",...}`.
4. Confirm persistence by creating a document, restarting/redeploying the service, and refreshing the page.

> If you deploy on a free tier without a persistent disk, SQLite data resets whenever the container restarts or spins down. Use the mounted disk path (`/var/data/collabdocs.sqlite`) for durable storage.

## Documentation

- [`ARCHITECTURE.md`](./ARCHITECTURE.md): System design, SQLite schema, permission matrix, tradeoffs, and known limitations.
- [`AI_WORKFLOW.md`](./AI_WORKFLOW.md): AI tools used, what changed/rejected, and verification discipline.
- [`SUBMISSION.md`](./SUBMISSION.md): Exact submission inventory, placeholders for live/video links, status, and next steps.
