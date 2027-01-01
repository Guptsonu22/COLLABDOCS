# CollabDocs Architecture Note

## System Architecture

CollabDocs is organized as a single-service full-stack TypeScript application. In development, Vite (`localhost:5173`) proxies `/api` to the Express server (`localhost:3001`). In production, Express serves both the `/api/*` REST API and the compiled React SPA bundle (`dist/`) from one process backed by a persistent SQLite file (`DATABASE_PATH`).

```text
Browser (React 19 + Vite + TipTap v2 + Tailwind CSS v4 + Radix UI)
  |
  |  Same-origin fetch (/api/*) with X-Demo-User-Id header
  |  JSON payloads (<= 2 MB) and multipart/form-data file imports (<= 1 MB)
  v
Express 4 Server (server/app.ts, bound to 0.0.0.0:$PORT in server/index.ts)
  |-- Security headers & Cache-Control: no-store (server/middleware/security.ts)
  |-- Strict allowlist CORS (ALLOWED_ORIGINS, empty = same-origin only)
  |-- Bounded in-memory rate limiters (server/middleware/rateLimit.ts)
  |-- Demo identity middleware (server/middleware/auth.ts)
  |-- Zod schemas + iterative content bounds (server/schemas.ts)
  |-- Routes: health, users, documents (server/routes/*)
  |-- Services: DocumentService, fileImport, contentUtils (server/services/*)
  |-- Centralized safe error handler (server/middleware/errors.ts)
  |-- Static asset serving + SPA fallback to dist/index.html
  v
SQLite via better-sqlite3 (WAL, foreign_keys = ON, busy_timeout = 5000)
```

## Frontend Structure (`src/`)

- `src/main.tsx`: React root mount.
- `src/index.css`: Tailwind CSS v4 design tokens (`#F6F5F1` canvas, `#1E4D45` pine accent, `Newsreader` serif + `DM Sans` sans), TipTap prose rules, search-cancel reset, focus-visible ring, and reduced-motion rules.
- `src/App.tsx`: Top-level state for seeded users, active demo user (`localStorage` key `collabdocs.activeUserId`), History API routing (`/` and `/docs/:id` with `pushState`/`popstate`), lazy-loaded `DocumentEditor` (`React.lazy` + `Suspense`), `AbortController` + request-sequence guarded search fetching, upload/share/delete dialogs, editor leave-guard hook, skip-to-main-content link, and dismissible toast notifications.
- `src/lib/`:
  - `api.ts`: Typed same-origin fetch wrapper attaching `X-Demo-User-Id`, encoding path params, and throwing structured `ApiClientError` instances (including safe handling of non-JSON gateway responses).
  - `markdownExport.ts`: Client-side TipTap JSON to Markdown converter and Blob download helper.
  - `utils.ts`: `cn()`, relative/clock timestamp formatters, `getInitials()`, and `countContentWords()`.
- `src/components/`:
  - `AppHeader.tsx`: Brand mark, `Demo Auth` indicator, and accessible Radix `DropdownMenu` account switcher.
  - `Dashboard.tsx`: Workspace header (`Upload file`, `New document`), `/` and `Escape` search field, inline searching state, dual-section skeletons, empty/error retry states, and **Owned documents** / **Shared with me** grids.
  - `DocumentCard.tsx`: Title, role badge with icon, sharing/ownership metadata, excerpt, relative timestamp, word count, and share/delete actions.
  - `DocumentEditor.tsx`: Sub-bar (back, role badge, save status, `Save`, `Export .md`, `Share`, owner-only `Delete`), TipTap editor instance, hydration guard, `AbortController` load cancellation, debounced auto-save (`900 ms`) with optimistic concurrency (`expectedUpdatedAt` -> `409 VERSION_CONFLICT` + `Reload latest`), `Ctrl+S`/`Cmd+S`, `beforeunload`, `Stay and retry` / `Discard and leave` guard, retryable load error state, and read-only lock banner.
  - `EditorToolbar.tsx`: Undo/redo, Normal text, H1, H2, Bold, Italic, Underline, Bullet list, Numbered list subscribing directly to TipTap `selectionUpdate`/`transaction` via a compact boolean snapshot string (avoiding whole-editor rerenders), live `aria-pressed`, `aria-keyshortcuts`, block indicator, and arrow-key roving focus.
  - `ShareDialog.tsx`: Invite by email, Radix `Select` role picker (`Can view` / `Can edit`), role helper copy, demo email quick-pick chip, owner/collaborator list, inline role updates, and revoke button.
  - `UploadDialog.tsx`: Drag-and-drop and file-picker modal for `.txt` and `.md` (1 MB max), client pre-validation, custom title field, and clear error banners.
  - `ConfirmDialog.tsx`: Accessible confirmation modal used for document deletion and discarding failed unsaved edits.
  - `ui/`: Reusable `badge.tsx`, `button.tsx`, `dialog.tsx` (Radix Dialog), and `input.tsx`.

Shared contracts between frontend and backend live in `shared/types.ts`.

## Backend Structure (`server/`)

- `server/config.ts`: Reads `PORT`, `NODE_ENV`, `DATABASE_PATH`, `MAX_UPLOAD_BYTES`, `CLIENT_DIST_PATH`, and `ALLOWED_ORIGINS` via `dotenv`.
- `server/db.ts`: Initializes SQLite, creates parent dirs, enables `WAL`, `foreign_keys = ON`, and `busy_timeout = 5000`, runs idempotent schema migrations, and seeds users + starter documents once using `app_meta`.
- `server/index.ts`: Binds `0.0.0.0:$PORT`, guards duplicate `SIGINT`/`SIGTERM`, calls `server.closeIdleConnections?.()`, enforces a 10s forced-exit timeout, and closes SQLite cleanly.
- `server/app.ts`: Express factory exported without binding a port so Supertest runs against isolated temp databases. Wires security headers, CORS, rate limiters, JSON body parser (`2mb`), routers, `/api/*` `404` fallback, static `dist/` + SPA `index.html` fallback, and `errorHandler`.
- `server/schemas.ts`: Iterative `assertSafeContentBounds()` pre-check (depth `<= 16`, nodes `<= 5,000`, serialized JSON `<= 1.5 MB`), strict TipTap node/mark/`attrs` allowlists (including `orderedList` `attrs.type`), `.strict()` object schemas, control-char title checks, `resourceIdSchema`, and `searchQuerySchema`.
- `server/middleware/`:
  - `auth.ts`: Resolves demo user from `X-Demo-User-Id` or `X-Demo-User-Email`, validates header length/control chars, and rejects conflicting dual headers (`400 DEMO_USER_CONFLICT`).
  - `security.ts`: Sets CSP (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`, production `HSTS`, `Cache-Control: no-store` on `/api/*`, and strict origin-allowlist CORS.
  - `rateLimit.ts`: Bounded-memory fixed-window limiter with `Retry-After` and `X-RateLimit-*` headers.
  - `errors.ts`: Maps `AppError`, `ZodError`, `MulterError`, malformed JSON (`SyntaxError`), and `entity.too.large` (`413`) into consistent JSON `{ error: { code, message, details? } }` responses without stack traces.
- `server/routes/`: `health.ts`, `users.ts`, `documents.ts` (note `/import` is registered before `/:id`).
- `server/services/`:
  - `documents.ts`: Prepared-statement CRUD, access resolution, plain-text search, share upsert/revoke, and explicit `403` guards against owner spoofing or ownership changes.
  - `fileImport.ts`: Strictly validates uploaded `.txt`/`.md` buffers and converts them into TipTap JSON nodes without injecting raw HTML.
  - `contentUtils.ts`: Iterative `extractPlainText()` (capped traversal), `buildExcerpt()`, and `countWords()`.

## API Design

All `/api/documents` endpoints require `X-Demo-User-Id` or `X-Demo-User-Email`. General `/api` traffic is capped at `180/min` per IP; `PATCH /api/documents/:id` is capped at `90/min` per IP; create/import/delete/share/revoke routes are capped at `30/min` per IP.

| Method & Endpoint | Access | Notes |
| --- | --- | --- |
| `GET /api/health` | Public | Runs `SELECT 1`; returns `{ status, database, uptimeSeconds, timestamp }` (`503` on DB failure). |
| `GET /api/users` | Public | Returns seeded demo users and `demoAuthNotice`. |
| `GET /api/documents?q=` | Active user | Returns `{ owned, shared }` sorted by `updated_at DESC`; filters title, owner, and extracted plain text (`q <= 200` chars). |
| `POST /api/documents` | Active user | Creates doc owned by active user; mismatched `ownerId`/`owner_id` returns `403`. |
| `POST /api/documents/import` | Active user | `multipart/form-data` (`file`, optional `title`, `files: 1`, `fields: 5`, `fieldSize: 1024`). Converts `.txt`/`.md` to new TipTap document. |
| `GET /api/documents/:id` | Owner/Editor/Viewer | Returns full `DocumentDetail` with `contentJson` and `shares`. |
| `PATCH /api/documents/:id` | Owner/Editor | Updates `title` and/or `contentJson` (`application/json` required, else `415`). Supports optional `expectedUpdatedAt` (`409 VERSION_CONFLICT` on stale update) and monotonic `updated_at`. Rejects viewers and ownership changes (`403`). |
| `DELETE /api/documents/:id` | Owner only | Deletes document and cascades `document_shares` rows. |
| `GET /api/documents/:id/shares` | Owner/Editor/Viewer | Returns owner + collaborator list. |
| `POST /api/documents/:id/share` | Owner only | Upserts `viewer` or `editor` permission by demo email (`201` created, `200` updated). |
| `DELETE /api/documents/:id/shares/:userId` | Owner only | Revokes collaborator access. |

## Database Schema (SQLite)

- **`users`**: `id TEXT PK`, `name TEXT NOT NULL`, `email TEXT NOT NULL UNIQUE COLLATE NOCASE`, `created_at TEXT NOT NULL`
- **`documents`**: `id TEXT PK`, `title TEXT NOT NULL`, `content_json TEXT NOT NULL`, `owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- **`document_shares`**: `id TEXT PK`, `document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE`, `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `permission TEXT NOT NULL CHECK (permission IN ('viewer', 'editor'))`, `created_at TEXT NOT NULL`, `UNIQUE (document_id, user_id)`
- **`app_meta`**: `key TEXT PK`, `value TEXT NOT NULL` (stores `seed_completed = '1'`)

Indexes:
- `idx_documents_owner_updated` on `documents(owner_id, updated_at DESC)`
- `idx_document_shares_user` on `document_shares(user_id)`
- `idx_document_shares_document` on `document_shares(document_id)`

## Authentication and Authorization

- **Authentication (demo-only)**: `createDemoAuthMiddleware` resolves the active user from `X-Demo-User-Id` or `X-Demo-User-Email` against the `users` table. It rejects missing (`401`), unknown (`401`), oversized/control-char (`400`), and conflicting dual headers (`400`). It provides **no** password check, signed session, or production security.
- **Authorization matrix**:

| Operation | Owner | Editor | Viewer | Non-collaborator |
| --- | --- | --- | --- | --- |
| Read document & shares | Allowed | Allowed | Allowed | `403` |
| Edit title / content (`PATCH`) | Allowed | Allowed | `403` | `403` |
| Change `ownerId` / `owner_id` | `403` | `403` | `403` | `403` |
| Delete document (`DELETE`) | Allowed | `403` | `403` | `403` |
| Invite / update / revoke shares | Allowed | `403` | `403` | `403` |

## Document Persistence and Upload Flow

### Editing & Persistence Flow
1. Opening `/docs/:id` loads `DocumentDetail` from SQLite while `isHydratingRef` blocks `onUpdate` callbacks during `editor.commands.setContent(loaded.contentJson, false)`.
2. Edits update refs immediately, bump the live word count, mark `Unsaved changes`, and schedule a debounced `PATCH` after `900 ms` with `expectedUpdatedAt` (or save immediately on `Save`, `Ctrl+S`/`Cmd+S`, title blur, or navigation).
3. On the server, `requireJsonContentType` enforces `application/json` (`415`), `assertSafeContentBounds()` checks depth/nodes/bytes iteratively, Zod validates the strict TipTap schema, `DocumentService.update()` verifies `owner`/`editor` access and `expectedUpdatedAt` (`409` on conflict), and SQLite writes JSON safely via prepared statements with monotonic `updated_at`.
4. On failure (`ERR_CONNECTION_REFUSED`, `409`, `4xx`, `5xx`), edits remain in memory inside the editor with a retryable alert banner (`Reload latest` on `409`), `beforeunload` warning, and a `Stay and retry` / `Discard and leave` guard on navigation or account switch.

### File Upload Flow
1. User selects or drops a `.txt` or `.md` file in `UploadDialog` (client pre-checks extension, empty size, and 1 MB cap; optional custom title).
2. `POST /api/documents/import` buffers the file in memory (`multer.memoryStorage()`, never written to disk, `files: 1`, `fields: 5`, `fieldSize: 1024`).
3. `validateUploadedFile()` rejects path-traversal/control-char filenames, unsupported extensions/MIME types, empty/oversized files, null bytes, binary magic headers (`%PDF-`, ELF, ZIP/DOCX), invalid UTF-8, and disallowed control bytes; strips UTF-8 BOM and normalizes CRLF.
4. `convertTextToTipTapJson()` maps `.txt` literally into paragraphs and `.md` into headings, paragraphs, bullet lists, ordered lists, and inline bold/italic/`<u>` marks as pure ProseMirror JSON nodes (no raw HTML injection).
5. `DocumentService.create()` stores the document owned by the active user and navigates straight into `/docs/:id`.

## Important Design Decisions and Trade-Offs

1. **Single web service (Express + static Vite SPA)**: Eliminates CORS complexity, simplifies Render deployment to one service and one `/var/data` disk, and cleanly handles refreshes on `/docs/:id`. Trade-off: couples frontend and backend deploy cadence.
2. **TipTap ProseMirror JSON instead of HTML**: Lossless formatting across save/reopen cycles, easier Markdown export, and strong XSS resistance since raw HTML is never rendered. Trade-off: requires strict schema allowlisting (caught live when `orderedList` emitted `attrs: { start: 1, type: null }`).
3. **Plain-text extracted search instead of SQL `LIKE` on JSON**: Prevents false hits on structural keys like `"bulletList"`. Trade-off: linear in the active user's accessible docs; SQLite FTS5 would be preferred at large team scale.
4. **Transparent demo auth instead of full auth stack**: Keeps scope focused on the collaborative editor, sharing rules, file import, and verification within the assessment timebox. Trade-off: unsafe for real/private user data.
5. **Memory-only `.txt`/`.md` import**: Avoids disk cleanup risks, executable storage, and heavy `.docx`/`.pdf` parsers. Trade-off: limited to UTF-8 text and Markdown files.
6. **Lightweight History API routing**: Avoids pulling in a router dependency for two views while preserving deep links, refresh, and browser history.
7. **In-memory rate limiting & single-node SQLite**: Zero extra infra (no Redis/Postgres needed) for a single Render instance. Trade-off: does not share state across multiple replicas.
8. **Deferred Zod v4 upgrade**: `npm audit --omit=dev` flags `zod < 4.6.6` (`GHSA-mrhx-c7xc-m3w5`). Kept `zod@3` for stability during this release and mitigated collection exhaustion via iterative pre-Zod bounds checks.
