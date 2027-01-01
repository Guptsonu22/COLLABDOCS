# CollabDocs Assessment Submission

- **Product Name**: CollabDocs (Shared Document Workspace)
- **Candidate**: Sonu Kumar (`sonugupta411093@gmail.com`)
- **Role**: AI-Native Full Stack Product Engineer (Ajaia LLC)
- **Live Deployment URL**: `[ADD_VERIFIED_RENDER_URL_AFTER_DEPLOYING]` (configured via [`render.yaml`](./render.yaml); not yet deployed or verified live from this local session)
- **GitHub URL**: https://github.com/Guptsonu22/COLLABDOCS
- **Google Drive URL**: `[ADD_GOOGLE_DRIVE_FOLDER_URL]`
- **Walkthrough Video URL**: `[ADD_LOOM_OR_YOUTUBE_VIDEO_URL]` (also tracked in [`walkthrough_url.txt`](./walkthrough_url.txt))

## Documentation & Reports

- **Setup & Usage**: [`README.md`](./README.md)
- **Architecture Documentation**: [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- **AI Workflow Documentation**: [`AI_WORKFLOW.md`](./AI_WORKFLOW.md)
- **Security Audit**: [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md)
- **Test Report**: [`TEST_REPORT.md`](./TEST_REPORT.md)
- **Deployment Readiness Report**: [`DEPLOYMENT_REPORT.md`](./DEPLOYMENT_REPORT.md)

## Demo Accounts (Mock Authentication)

| Name | Email | User ID |
| --- | --- | --- |
| Sonu Kumar | `sonu@example.com` | `user-sonu` |
| Rahul Sharma | `rahul@example.com` | `user-rahul` |

Switch accounts using the dropdown in the top header. This sends `X-Demo-User-Id` for transparent assessment review and does **not** provide production authentication security.

Starter documents seeded on a fresh SQLite database:
- **Q1 Product Roadmap**: Owned by Sonu, shared with Rahul as `editor`.
- **Editorial Typography & Spacing Guidelines**: Owned by Sonu, shared with Rahul as `viewer`.
- **API Review Checklist**: Owned by Rahul, shared with Sonu as `viewer`.
- **Weekly Sync Draft**: Owned by Sonu (private).

## Verified Status Summary

- **Typecheck**: `npm run typecheck` passed (`0` errors, client + server).
- **Automated Tests**: `npm test` passed (`5/5` files, `34/34` tests across `tests/api.test.ts`, `tests/fileImport.test.ts`, `tests/frontendUtils.test.ts`, `tests/regression.test.ts`, `tests/security.test.ts`).
- **Production Build**: `npm run build` passed (`index-*.js` `448.64 kB` / `141.55 kB` gzipped + lazy `DocumentEditor-*.js` `342.74 kB` / `104.30 kB` gzipped + `dist-server/`; zero chunk warnings).
- **Local Production QA**: Verified compiled builds end to end across `390x844` mobile, `768x1024` tablet, `1024x768` laptop, and `1440x900` desktop viewports with `0` console errors, `0` CSP violations, lazy-chunk loading, deterministic autosave race & `500` no-retry-loop checks, real `409 VERSION_CONFLICT` recovery, full E2E user journey, and live outage-recovery testing (`ERR_CONNECTION_REFUSED` -> `Retry save` -> restart -> reload persistence).

## Exact Repository Files Included

### Root & Config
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

### Documentation & Reports
- `README.md`
- `ARCHITECTURE.md`
- `AI_WORKFLOW.md`
- `SECURITY_AUDIT.md`
- `TEST_REPORT.md`
- `DEPLOYMENT_REPORT.md`
- `SUBMISSION.md`
- `walkthrough_url.txt`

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
- `server/middleware/rateLimit.ts`
- `server/middleware/security.ts`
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
- `tests/frontendUtils.test.ts`
- `tests/regression.test.ts`
- `tests/security.test.ts`

*(Generated folders `node_modules/`, `dist/`, `dist-server/`, and `data/` are excluded via `.gitignore`.)*

## Incomplete Items & Remaining Manual Steps

1. **Commit & push remaining uncommitted files** (`server/index.ts`, `server/routes/health.ts`, `src/components/Dashboard.tsx`, `tests/regression.test.ts`, `tests/frontendUtils.test.ts`, `TEST_REPORT.md`, `DEPLOYMENT_REPORT.md`, and updated docs) to `origin/main`.
2. **Deploy to Render** via [`render.yaml`](./render.yaml) (Blueprint, `starter` plan with `/var/data` disk) and run the 7 live checks in [`DEPLOYMENT_REPORT.md`](./DEPLOYMENT_REPORT.md).
3. **Record a 3 to 5 minute walkthrough video** (Loom or unlisted YouTube), save the link in `walkthrough_url.txt`, and update the URL placeholders above.
4. **Upload the submission package** (excluding `node_modules/` and `data/`) to Google Drive and update the Google Drive URL placeholder above.

## What I Would Build Next (With Another 2 to 4 Hours)

1. Replace transparent mock auth with real user accounts, signed `HttpOnly` `Secure` cookies, and CSRF protection.
2. Add document version history (`document_revisions`) and optimistic concurrency (`expectedUpdatedAt`) to prevent simultaneous overwrite conflicts.
3. Move document search to SQLite FTS5 for scalable full-text indexing.
4. Code-split `DocumentEditor` with `React.lazy` to reduce the initial client bundle size warning, and add Playwright E2E specs in CI.
5. Migrate `zod` from v3 to v4 in a dedicated branch to clear `GHSA-mrhx-c7xc-m3w5`.
