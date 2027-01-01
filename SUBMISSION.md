# CollabDocs Assessment Submission

- **Candidate**: Sonu Kumar (`sonugupta411093@gmail.com`)
- **Role**: AI-Native Full Stack Product Engineer (Ajaia LLC)
- **Live Product URL**: `[ADD_RENDER_LIVE_URL_AFTER_DEPLOYING]` (configured via [`render.yaml`](./render.yaml), not yet deployed from this local session)
- **Walkthrough Video URL**: `[ADD_LOOM_OR_YOUTUBE_LINK_HERE]`

> Before submitting to Google Drive, deploy to Render using the steps in [`README.md`](./README.md), verify `https://<your-service>.onrender.com/api/health`, record your 3 to 5 minute walkthrough video, replace the two placeholders above, and add a `walkthrough_url.txt` file containing the public video link.

## Seeded Demo Accounts (Mock Authentication)

| Name | Email | User ID |
| --- | --- | --- |
| Sonu Kumar | `sonu@example.com` | `user-sonu` |
| Rahul Sharma | `rahul@example.com` | `user-rahul` |

Use the account switcher in the top header to switch between users. This is transparent mock authentication via `X-Demo-User-Id` for assessment review, not production identity security.

Starter documents seeded on a fresh SQLite database:
- **Q1 Product Roadmap** (owned by Sonu, shared with Rahul as `editor`)
- **Editorial Typography & Spacing Guidelines** (owned by Sonu, shared with Rahul as `viewer`)
- **API Review Checklist** (owned by Rahul, shared with Sonu as `viewer`)
- **Weekly Sync Draft** (owned by Sonu, private)

## Exact Files Included

### Root & Configuration
- `.env.example`
- `.gitignore`
- `index.html`
- `package.json`
- `package-lock.json`
- `render.yaml`
- `tsconfig.json`
- `tsconfig.server.json`
- `vite.config.ts`
- `vitest.config.ts`
- `public/favicon.svg`

### Documentation Deliverables
- `README.md`
- `ARCHITECTURE.md`
- `AI_WORKFLOW.md`
- `SUBMISSION.md`

### Shared Types
- `shared/types.ts`

### Backend (`server/`)
- `server/app.ts`
- `server/config.ts`
- `server/db.ts`
- `server/index.ts`
- `server/schemas.ts`
- `server/middleware/auth.ts`
- `server/middleware/errors.ts`
- `server/routes/documents.ts`
- `server/routes/health.ts`
- `server/routes/users.ts`
- `server/services/contentUtils.ts`
- `server/services/documents.ts`
- `server/services/fileImport.ts`

### Frontend (`src/`)
- `src/App.tsx`
- `src/index.css`
- `src/main.tsx`
- `src/lib/api.ts`
- `src/lib/markdownExport.ts`
- `src/lib/utils.ts`
- `src/components/AppHeader.tsx`
- `src/components/ConfirmDialog.tsx`
- `src/components/Dashboard.tsx`
- `src/components/DocumentCard.tsx`
- `src/components/DocumentEditor.tsx`
- `src/components/EditorToolbar.tsx`
- `src/components/ShareDialog.tsx`
- `src/components/UploadDialog.tsx`
- `src/components/ui/badge.tsx`
- `src/components/ui/button.tsx`
- `src/components/ui/dialog.tsx`
- `src/components/ui/input.tsx`

### Automated Tests (`tests/`)
- `tests/api.test.ts`
- `tests/fileImport.test.ts`

*(Generated runtime artifacts `node_modules/`, `dist/`, `dist-server/`, and `data/` are excluded by `.gitignore` and recreated by `npm install && npm run build && npm start`.)*

## What Is Working (Verified Locally)

- **Document creation, rename, edit, delete**: Full CRUD persisted in SQLite (`better-sqlite3`), with deep-linked `/docs/:id` URLs that survive browser refreshes.
- **Rich-text editing (TipTap)**: Normal text, H1, H2, bold, italic, underline, bullet lists, numbered lists, undo/redo, live word count, and client-side Markdown export (`.md`).
- **Debounced auto-save & error resilience**: 900 ms debounce + manual `Save` / `Ctrl+S` (`Cmd+S`), live status indicators, hydration guard preventing false saves on open, and retryable error retention.
- **File upload & import**: `.txt` and `.md` UTF-8 files (max 1 MB) parsed safely into editable TipTap JSON with validation rejecting unsupported extensions, empty files, null-byte binaries, invalid UTF-8, and oversized payloads.
- **Sharing & access control**: Owner, editor, and viewer permissions enforced in Express (`403` for viewer edits, deletes, share management, and ownership tampering) and reflected in the UI (read-only lock banner, disabled toolbar, read-only title).
- **Dashboard & search**: Distinct **Owned documents** and **Shared with me** sections, plain-text search (no JSON structural key false matches), loading skeletons, empty states, and retryable errors.
- **Responsive layout**: Verified desktop (`1280x800`) and mobile (`390x844`) views with accessible Radix dropdown/select/dialog controls (Escape closes nested dropdowns and dialogs cleanly).
- **Automated tests**: `npm test` passed `9/9` tests across `tests/api.test.ts` and `tests/fileImport.test.ts` (including disk persistence across reopening the SQLite file).

## What Is Incomplete / Intentionally Deprioritized

- **Production authentication**: Demo account switcher (`X-Demo-User-Id`) is intentionally transparent mock auth for assessment review.
- **Live Render deployment & walkthrough video**: Configuration (`render.yaml`, persistent disk instructions, `/api/health`) is ready; deploying to Render and recording the walkthrough video remain manual candidate steps.
- **Real-time collaborative editing**: No WebSocket/CRDT presence or live multi-cursor syncing; simultaneous saves use last-write-wins.
- **`.docx` / `.pdf` import & inline comments / version history**: Deferred to keep the core slice focused and maintainable.
- **Single-file JS bundle warning**: Vite reported the main client bundle exceeds 500 kB minified (`~242 kB` gzipped) because TipTap/ProseMirror is loaded eagerly. Code-splitting `DocumentEditor` via `React.lazy` is a clean next optimization.

## What I Would Build Next (With Another 2 to 4 Hours)

1. **Real authentication & user invites**: Replace mock headers with session-based auth (email/password or magic link) and allow creating accounts or inviting emails before signup.
2. **Version history & conflict detection**: Add an append-only `document_revisions` snapshot table and `expectedUpdatedAt` optimistic concurrency check so two editors cannot silently overwrite each other.
3. **Full-text search with SQLite FTS5**: Move plain-text search indexing into SQLite FTS5 for scalable search across thousands of documents.
4. **Bundle splitting & frontend component tests**: Lazy-load `DocumentEditor` to shrink the initial dashboard payload and add Playwright E2E specs in CI.
5. **Comments / review suggestions**: Add document-level threaded comments so viewers can leave feedback without edit access.
