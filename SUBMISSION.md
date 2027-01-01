# CollabDocs Assessment Submission

- **Product Name**: CollabDocs (Shared Document Workspace)
- **Candidate**: Sonu Kumar (`sonugupta411093@gmail.com`)
- **Role**: AI-Native Full Stack Product Engineer (Ajaia LLC)
- **Live Deployment URL**: https://collabdocs-cdcj.onrender.com (Render Free web service, Node `26.15.1`, verified live `2027-01-01`; ephemeral SQLite resets on sleep/redeploy, persistent `/var/data` disk configured in [`render.yaml`](./render.yaml))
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
- **Live Production Verification (`https://collabdocs-cdcj.onrender.com`)**: Verified `GET /api/health` (`200`, `database: "connected"`), all security headers (`CSP`, `HSTS`, `DENY`, `nosniff`, `no-store`), negative API/RBAC checks (`401`/`403`/`415`/`404`), create/bold/save/refresh persistence, `.md` upload, share/viewer-lock/editor/revoke/delete, `390x844` mobile layout, `0` console errors, and `0` CSP violations. Live workspace was cleaned back to the 4 seeded demo docs.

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

1. **Record a 3 to 5 minute walkthrough video** (Loom or unlisted YouTube), save the link in [`walkthrough_url.txt`](./walkthrough_url.txt), and update the video URL placeholder above.
2. **Upload the submission package** (excluding `node_modules/` and `data/`) to Google Drive and update the Google Drive URL placeholder above.
3. **Optional durable storage upgrade**: Current live deployment uses Render's Free tier (no card required for reviewers; SQLite resets on sleep/restart). Upgrade to Starter plan + `/var/data` disk via [`render.yaml`](./render.yaml) if persistent live production storage is needed beyond assessment review.

## What I Would Build Next (With Another 2 to 4 Hours)

1. Replace transparent mock auth with real user accounts, signed `HttpOnly` `Secure` cookies, and CSRF protection.
2. Add document version history (`document_revisions`) and optimistic concurrency (`expectedUpdatedAt`) to prevent simultaneous overwrite conflicts.
3. Move document search to SQLite FTS5 for scalable full-text indexing.
4. Code-split `DocumentEditor` with `React.lazy` to reduce the initial client bundle size warning, and add Playwright E2E specs in CI.
5. Migrate `zod` from v3 to v4 in a dedicated branch to clear `GHSA-mrhx-c7xc-m3w5`.
