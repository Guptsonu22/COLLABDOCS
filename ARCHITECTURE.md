# CollabDocs Architecture Note

## Overview

CollabDocs is structured as a single-service full-stack TypeScript application to keep local setup, testing, and deployment straightforward within the assessment timebox.

```text
Browser (React 19 + Vite + TipTap + Tailwind CSS)
  |
  |  JSON REST API (X-Demo-User-Id header) + multipart/form-data upload
  v
Express 4 Server (server/app.ts)
  |-- Demo Auth Middleware (server/middleware/auth.ts)
  |-- Zod Validation Schemas (server/schemas.ts)
  |-- Document & Share Service (server/services/documents.ts)
  |-- Safe File Import Parser (server/services/fileImport.ts)
  |-- Centralized Error Handler (server/middleware/errors.ts)
  |-- Static SPA Serving (dist/) in production
  v
SQLite via better-sqlite3 (WAL mode, PRAGMA foreign_keys = ON)
  Persistent path configured via DATABASE_PATH
```

## Database Schema

Three core tables hold application data, plus a tiny `app_meta` table to track one-time starter seeding:

- **`users`**: `id`, `name`, `email` (unique, case-insensitive), `created_at`
- **`documents`**: `id`, `title`, `content_json` (TipTap ProseMirror JSON string), `owner_id` (FK -> `users.id` cascade), `created_at`, `updated_at`
- **`document_shares`**: `id`, `document_id` (FK -> `documents.id` cascade), `user_id` (FK -> `users.id` cascade), `permission` (`CHECK IN ('viewer', 'editor')`), `created_at`, `UNIQUE(document_id, user_id)`
- **`app_meta`**: `key`, `value` (`seed_completed = '1'` so deleting starter documents never resurrects them on restart)

Indexes:
- `idx_documents_owner_updated (owner_id, updated_at DESC)` for fast owned document listing.
- `idx_document_shares_user (user_id)` for fast "Shared with me" lookups.
- `idx_document_shares_document (document_id)` for fast collaborator lists and share counts.

## Permission Model

Every `/api/documents` route resolves the active user from `X-Demo-User-Id` (or `X-Demo-User-Email`) and computes effective access (`owner`, `editor`, `viewer`, or `null`) inside `DocumentService`:

| Action | Owner | Editor | Viewer | Non-collaborator |
| --- | --- | --- | --- | --- |
| Read document & shares | Allowed | Allowed | Allowed | `403` |
| Edit title / content (`PATCH`) | Allowed | Allowed | `403` | `403` |
| Change `ownerId` (`PATCH` / `POST`) | Rejected (`403`) | Rejected (`403`) | Rejected (`403`) | Rejected (`403`) |
| Delete document (`DELETE`) | Allowed | `403` | `403` | `403` |
| Invite / update / revoke shares | Allowed | `403` | `403` | `403` |

In the UI, `DocumentEditor` mirrors these checks by locking `editor.setEditable(false)`, marking the title input `readOnly`, disabling formatting controls, and hiding delete/invite controls when not permitted. Server-side enforcement remains the source of truth.

## Key Implementation Decisions & Tradeoffs

1. **TipTap JSON storage instead of HTML strings**: Storing ProseMirror JSON avoids storing raw HTML blobs, keeps formatting (`heading`, `bold`, `italic`, `underline`, `bulletList`, `orderedList`) lossless across save/reopen cycles, and simplifies structured Markdown export.
2. **Search over extracted plain text instead of SQL `LIKE` on `content_json`**: Running SQL `LIKE` against serialized JSON produces false positives on node names such as `"paragraph"` or `"bulletList"`. Extracting prose in `DocumentService.listForUser` avoids false hits at small-team document counts. At larger scale, this should move to an SQLite FTS5 virtual table indexed on title and extracted plain text.
3. **Restricted Markdown-to-JSON import (no raw HTML injection)**: `fileImport.ts` validates file extension (`.txt`, `.md`), MIME type, size limit (`MAX_UPLOAD_BYTES`), null bytes (binary detection), and strict UTF-8 decoding. Inline Markdown marks (`**bold**`, `*italic*`, `<u>underline</u>`) are mapped directly to TipTap JSON mark objects, never parsed as raw HTML.
4. **Debounced auto-save with hydration guard and error retention**: Editing debounces `PATCH` calls by 900 ms rather than writing on every keystroke. Loading or switching documents sets a hydration guard so `editor.commands.setContent(..., false)` never triggers a spurious write. If a save fails, edits remain in memory inside the editor with a retry banner and `beforeunload` warning.
5. **Single Express web service for Render**: Serving the Vite bundle from Express removes CORS configuration, keeps deployment to one service plus one persistent disk, and handles SPA deep-link refreshes (`/docs/:id`).
6. **Transparent demo authentication**: Building full signup, email verification, password hashing, and session cookies would have consumed time better spent on core editor polish, permission tests, and file import reliability. Mock account switching is explicitly labeled in the UI, API error messages, and docs.
7. **Minimal History API routing**: With only two views (Dashboard and Document Editor), lightweight `pushState` + `popstate` routing supports deep links, browser back/forward, and page refreshes without adding a routing framework dependency.

## Known Limitations

- **Demo auth only**: Anyone can pass any seeded `X-Demo-User-Id` header. Do not expose real user data behind this mechanism.
- **No real-time multi-cursor sync**: Concurrent edits from two open tabs use last-write-wins semantics on `PATCH`.
- **No `.docx` or `.pdf` parsing**: File import intentionally scopes to `.txt` and `.md` to avoid brittle binary parsing libraries and oversized bundles.
- **Single-node SQLite**: Appropriate for a single-instance deployment with a persistent disk, not horizontal multi-instance scaling.
- **Fixed seeded accounts**: Sharing targets existing rows in `users` (`sonu@example.com`, `rahul@example.com`).
