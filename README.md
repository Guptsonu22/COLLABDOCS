# CollabDocs

CollabDocs is a lightweight collaborative document workspace built for the Ajaia AI-Native Full Stack Product Engineer assessment. It delivers a focused end-to-end writing, rich-text formatting, file-import, SQLite persistence, sharing, security-hardening, and deployment-ready full-stack slice without paid services or unnecessary infrastructure.

## Features

- **Document creation and management**: Create, rename, open, search, delete (with confirmation), and organize documents across **Owned documents** and **Shared with me** sections.
- **Rich-text editing (TipTap v2)**: Normal paragraph text, Heading 1, Heading 2, bold, italic, underline, bullet lists, numbered lists, undo/redo, live word count, and client-side Markdown export (`.md`).
- **Live toolbar & keyboard ergonomics**: Active formatting states update on every click and cursor move via TipTap selection/transaction tracking, right-hand block indicator, WAI-ARIA arrow-key toolbar navigation (`ArrowLeft`/`ArrowRight`/`Home`/`End`), `Enter` in title moves focus to the body, `Ctrl+S` / `Cmd+S` triggers immediate save, `/` focuses dashboard search, and `Escape` closes dialogs or clears search.
- **Resilient saving & outage recovery**: Debounced auto-save (900 ms) plus manual save, visible status indicators (`Saved`, `Unsaved changes`, `Saving...`, `Save failed. Retry`), hydration guard preventing spurious saves on load, optimistic concurrency (`expectedUpdatedAt` -> `409 VERSION_CONFLICT` + `Reload latest` banner), edit retention in memory on failure, `beforeunload` warning, and a `Stay and retry` / `Discard and leave` dialog on navigation or account switch.
- **File upload and import**: Import local `.txt` and `.md` files (UTF-8, max 1 MB by default) directly into new editable TipTap documents with extension, MIME type, size, empty/whitespace, filename-traversal, null-byte, binary magic-header (`%PDF-`, ELF, ZIP/DOCX), control-character, and strict UTF-8 validation.
- **Sharing and role-based access control**: Owner, editor, and viewer roles enforced server-side on every `/api/documents` endpoint and mirrored in the UI with role icons, read-only banner, disabled toolbar, and collaborator management (`Can view` / `Can edit` / remove access).
- **Security hardening**: Defensive HTTP headers (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`, production `HSTS`, `Cache-Control: no-store` on `/api/*`), strict allowlist CORS (`ALLOWED_ORIGINS`), `415 UNSUPPORTED_MEDIA_TYPE` on non-JSON mutation payloads, bounded in-memory rate limiting (`180/min` general `/api`, `90/min` `PATCH`, `30/min` create/import/delete/share mutations), iterative TipTap JSON depth/node/size bounds on both writes and imports before Zod parsing, `.strict()` schemas, and safe error responses without stack traces.
- **Responsive & accessible UI**: Verified across `390x844` mobile, `768x1024` tablet, `1024x768` laptop, and `1440x900` desktop viewports with lazy-loaded editor code splitting, a skip-to-main-content link, Radix UI accessible primitives, visible focus indicators, and dismissible notifications.

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, TipTap v2 (`@tiptap/react`, `starter-kit`, `underline`, `placeholder`), Radix UI (`Dialog`, `DropdownMenu`, `Select`), Lucide icons.
- **Backend**: Node.js (`>= 20.0.0`, tested locally on `v24.21.0`), Express 4, TypeScript (`NodeNext`), Zod 3, Multer v2 (`memoryStorage`), `dotenv`.
- **Database**: SQLite via `better-sqlite3` (`WAL` mode, `PRAGMA foreign_keys = ON`, `busy_timeout = 5000`).
- **Testing**: Vitest 3 + Supertest 7 with isolated temporary SQLite database files.
- **Deployment target**: Single Node.js web service deployed live at **https://collabdocs-cdcj.onrender.com** (Render Free tier, ephemeral SQLite; [`render.yaml`](./render.yaml) configures Starter + persistent `/var/data` disk for durable production storage).

## Installation

### Prerequisites

- Node.js 20 or newer (verified locally on `v24.21.0`)
- npm 10 or newer (verified locally on `11.19.0`)

### Setup

```bash
npm install
```

Optional: copy `.env.example` to `.env` to override defaults:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

## Environment Configuration

All variables are documented with placeholders in [`.env.example`](./.env.example).

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3001` | HTTP port the Express server binds to on `0.0.0.0` (Render injects `PORT` automatically). |
| `NODE_ENV` | `development` | Runtime mode (`development`, `production`, or `test`). Enables `HSTS` and `trust proxy = 1` in `production`. |
| `DATABASE_PATH` | `./data/collabdocs.sqlite` | Persistent SQLite database path. Set to `/var/data/collabdocs.sqlite` on Render. Parent directories are created automatically. |
| `MAX_UPLOAD_BYTES` | `1048576` | Max upload size in bytes for `.txt` and `.md` imports (default 1 MB). |
| `CLIENT_DIST_PATH` | `./dist` | Optional path to the built Vite frontend bundle served by Express in production. |
| `ALLOWED_ORIGINS` | *(empty)* | Optional comma-separated CORS origin allowlist. Leave empty for same-origin single-service deployments. |

## Development and Production Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Runs Express API (`localhost:3001`, `tsx watch`) and Vite dev server (`localhost:5173`, proxying `/api` to `3001`). |
| `npm run dev:server` | Runs only the Express backend in watch mode. |
| `npm run dev:client` | Runs only the Vite frontend dev server. |
| `npm run build` | Builds both the Vite frontend (`dist/`) and server TypeScript output (`dist-server/`). |
| `npm run build:client` | Builds only `dist/`. |
| `npm run build:server` | Compiles only `dist-server/`. |
| `npm start` | Starts the compiled production server (`node dist-server/server/index.js`), serving `/api/*` and the SPA bundle. |

For Render deployment, [`render.yaml`](./render.yaml) configures:
- **Build command**: `npm ci --include=dev && npm run build` (required because `NODE_ENV=production` otherwise skips `devDependencies`)
- **Start command**: `npm start`
- **Health check path**: `/api/health`
- **Persistent disk**: `collabdocs-sqlite-data` mounted at `/var/data` (`1 GB`, `plan: starter`)

## Test and Quality Commands

```bash
npm run typecheck
npm test
npm run test:watch
```

Verified locally:
- `npm run typecheck`: `0` errors on both `tsconfig.json` and `tsconfig.server.json`.
- `npm test`: `5/5` test files passed, `34/34` tests passed (`tests/api.test.ts`, `tests/fileImport.test.ts`, `tests/frontendUtils.test.ts`, `tests/regression.test.ts`, `tests/security.test.ts`).
- `npm run build`: succeeded cleanly with zero Vite chunk warnings (`index-*.js` is `448.64 kB` / `141.55 kB` gzipped; lazy `DocumentEditor-*.js` is `342.74 kB` / `104.30 kB` gzipped).

## Supported File Upload Formats

- **Allowed**: `.txt` (plain UTF-8 text, literal characters preserved) and `.md` (headings `#`/`##`, bold `**...**`/`__...__`, italic `*...*`/`_..._`, `<u>...</u>` underline mapped directly to TipTap marks, bullet lists, and ordered lists).
- **Limit**: `1 MB` (`1048576` bytes by default).
- **Rejected**: Unsupported extensions (`.exe`, `.docx`, `.pdf`, double extensions like `.md.exe`), disallowed MIME types (`text/html`, images, etc.), empty/whitespace-only files, invalid UTF-8 bytes, null bytes, binary magic signatures (`%PDF-`, ELF, ZIP/DOCX), disallowed ASCII control bytes, and path-traversal filenames.

## Demo Accounts and Limitations

> **Important**: CollabDocs uses transparent **mock authentication** for assessment review. Switching users sends `X-Demo-User-Id` (or `X-Demo-User-Email`) to the API. There are no passwords, signed sessions, or cryptographic identity tokens. Do **not** expose real or sensitive user data behind this mechanism.

Seeded demo accounts:

| Name | Email | User ID |
| --- | --- | --- |
| Sonu Kumar | `sonu@example.com` | `user-sonu` |
| Rahul Sharma | `rahul@example.com` | `user-rahul` |

Starter documents seeded once on a fresh database (protected by an `app_meta` sentinel so deleting starter docs never resurrects them on restart):
- **Q1 Product Roadmap**: Owned by Sonu, shared with Rahul as `editor`.
- **Editorial Typography & Spacing Guidelines**: Owned by Sonu, shared with Rahul as `viewer`.
- **API Review Checklist**: Owned by Rahul, shared with Sonu as `viewer`.
- **Weekly Sync Draft**: Owned by Sonu (private).

Key limitations:
- No real-time multi-cursor collaboration (concurrent saves use last-write-wins).
- Single-node SQLite and in-memory rate limiting (not horizontally multi-replica safe). The live Render Free-tier instance uses ephemeral storage (`/opt/render/project/src/data/collabdocs.sqlite`), so data resets on inactivity spin-down or redeploy unless upgraded to a paid Starter instance with the `/var/data` disk in [`render.yaml`](./render.yaml). Also note Render Free instances can take ~50s to wake from sleep on first request.
- Fixed demo accounts; sharing error messages list seeded demo emails for reviewer convenience.
- `npm audit` reports `zod < 4.6.6` (`GHSA-mrhx-c7xc-m3w5`, production high, mitigated via pre-Zod bounds checks) plus dev-only advisories under `vitest@3.2.7` (`@vitest/mocker`, `tinypool`). Breaking major upgrades to Zod v4 and Vitest v5 are deferred.

## Documentation

- [`ARCHITECTURE.md`](./ARCHITECTURE.md): System design, structure, API contract, database schema, auth/authz, persistence/upload flows, and trade-offs.
- [`AI_WORKFLOW.md`](./AI_WORKFLOW.md): AI tools used, prompts/workflow, code reviewed/modified, rejected suggestions, verification, and personal takeaways.
- [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md): Security findings, severity, fixes, and remaining limitations.
- [`TEST_REPORT.md`](./TEST_REPORT.md): QA regression scenarios, verified results, bugs fixed, and known gaps.
- [`DEPLOYMENT_REPORT.md`](./DEPLOYMENT_REPORT.md): Render readiness audit, pre-push inventory, risks, and pending live verification checklist.
- [`SUBMISSION.md`](./SUBMISSION.md): Deliverable links, placeholders, exact file inventory, and assessment summary.
