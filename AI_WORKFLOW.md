# AI-Native Workflow Note

## AI Tools Actually Used

- **Antigravity (Gemini Helium)** as the primary agentic coding assistant inside the local workspace for codebase inspection, implementation, security hardening, test generation, build execution, and documentation updates.
- **Built-in Browser QA Subagent** for automated click-through verification against compiled local production builds (`http://localhost:3001`, `3096`, `3097`, `3098`) across desktop (`1280x800`), tablet (`768x1024`), and mobile (`390x844`) viewports.

## How AI Assisted Development

1. **Full-stack vertical slice scaffolding**: Built the React 19 + Vite + Tailwind CSS v4 + TipTap v2 frontend alongside the Express 4 + `better-sqlite3` + Zod backend in one coherent TypeScript codebase.
2. **Iterative hardening & targeted audits**: Conducted structured passes covering deployment readiness (`render.yaml`, shutdown, health check), application security (headers, CORS, rate limits, TipTap JSON bounds, upload binary/traversal checks), UX/accessibility (live toolbar tracking, roving arrow-key focus, leave guard, skip link), and regression testing.
3. **Automated test authoring**: Wrote isolated temp-SQLite integration tests (`tests/api.test.ts`, `tests/regression.test.ts`, `tests/security.test.ts`) plus unit tests (`tests/fileImport.test.ts`, `tests/frontendUtils.test.ts`).
4. **Live browser QA execution**: Delegated systematic end-to-end flows including real outage-recovery testing (`ERR_CONNECTION_REFUSED` -> `Retry save` -> restart -> full reload persistence) and multi-viewport overflow checks.

## Important Prompts and Workflows

Development was driven through focused, phase-gated prompts rather than one giant generation:
1. **Build prompt**: Scoped CollabDocs around P0/P1 priorities (TipTap editor, SQLite persistence, sharing roles, `.txt`/`.md` upload, tests, Render config, docs).
2. **Phase 5 deployment audit prompt**: Inspected `render.yaml`, `package.json`, `server/db.ts`, `server/app.ts`, Git state, and secret exposure, stopping before pushing to GitHub for approval.
3. **Security audit prompt**: Audited auth headers, authorization/IDOR, API validation, rate limits, headers/CORS, upload handling, SQLite config, and frontend XSS sinks, adding `tests/security.test.ts` and `SECURITY_AUDIT.md`.
4. **UX & accessibility polish prompt**: Improved toolbar reactivity, keyboard navigation, unsaved-changes guards, card metadata, sharing clarity, error recovery, and mobile/tablet/desktop layouts.
5. **QA regression prompt**: Added missing edge-case tests (`tests/regression.test.ts`, `tests/frontendUtils.test.ts`), ran live outage recovery, fixed the `/` shortcut bug, and wrote `TEST_REPORT.md`.
6. **Render readiness & final docs prompts**: Verified shutdown/health/CORS/env/logs (`DEPLOYMENT_REPORT.md`) and consolidated accurate assessment docs without inventing metrics or live URLs.

## Generated Code Reviewed, Caught, or Modified

1. **Upgraded deprecated `multer` 1.x to `multer@^2.0.2`**: Removed install-time deprecation/vulnerability warning.
2. **Aligned `@types/express` to `^4.17.21`**: Matched `express@^4.21.2` instead of mixing v5 types.
3. **Fixed relative import path in `server/services/contentUtils.ts`**: Corrected `../shared/types.js` to `../../shared/types.js` for NodeNext compilation.
4. **Fixed Render build command in `render.yaml` and `README.md`**: Changed `npm ci && npm run build` to `npm ci --include=dev && npm run build` because `NODE_ENV=production` otherwise omits `vite` and `typescript` during build.
5. **Replaced native `<select>` controls after inspecting screenshots**: High-res screenshots exposed double dropdown chevrons, misaligned text baselines, and mobile header overflow (`401px` on a `390px` screen). Replaced with Radix `DropdownMenu` (account switcher) and Radix `Select` (permission pickers).
6. **Fixed TipTap `Normal text` toolbar highlight inside list items & live cursor reactivity**: Excluded `bulletList`/`orderedList` parents and added `selectionTick` tracking on `onSelectionUpdate`/`onTransaction`.
7. **Fixed `orderedList` strict schema regression caught in live CSP check**: TipTap StarterKit v2 emits `attrs: { start: 1, type: null }`; added `type: z.enum(['1', 'a', 'A', 'i', 'I']).nullable().optional()` in `server/schemas.ts` and a regression test in `tests/security.test.ts`.
8. **Fixed `/` search shortcut leaking literal `"/"` into the input**: Caught in live QA even after `setTimeout(..., 0)`. Moved focus to `keyup` (keeping `preventDefault()` on `keydown`) and re-verified `inputValue() === ""`.
9. **Fixed nested `role="button"` in `UploadDialog.tsx`**: Removed outer `role="button"` wrapper so the semantic `Browse files` button stays the single keyboard control inside the dropzone.
10. **Fixed mobile `390px` editor action-bar wrapping**: Collapsed the `Save` label below `440px` so `[Saved] [Save] [Export] [Share] [Trash]` fit neatly on one row (`339.88px <= 390px`).
11. **Updated path-traversal security test for Multer v2 (`busboy`) behavior**: Multer strips POSIX path prefixes before the handler runs; tested both `validateUploadedFile` directly (`INVALID_FILENAME`) and HTTP imported titles (no `..`, `/`, or `\`).

## Suggestions Rejected and Why

- **Force-upgrading `zod` from v3 to v4 (`npm audit fix --force`)**: Rejected during audit/release prep to avoid introducing a breaking major dependency change without a dedicated migration branch. Mitigated on CollabDocs inputs with `express.json({ limit: '2mb' })`, iterative pre-Zod depth/node/size bounds, and `.strict()` schemas.
- **Raw HTML Markdown rendering (`innerHTML` / `dangerouslySetInnerHTML`)**: Rejected to prevent XSS; Markdown converts strictly into TipTap JSON nodes/marks.
- **SQL `LIKE` search directly against `content_json`**: Rejected because queries like `"bulletList"` would falsely match serialized JSON keys.
- **Real-time WebSockets/CRDTs, `.docx`/`.pdf` parsing, full auth/OAuth, comments, and GitHub push without approval**: Deliberately cut to respect the assessment scope and keep core flows reliable and verifiable.
- **Hardcoding a fake Render URL or claiming unexecuted live checks passed**: Explicitly avoided; all unverified external steps remain marked `PENDING` or placeholder.

## How Correctness Was Verified

- **Type checking**: `npm run typecheck` passed with `0` errors on both client and server TypeScript configs.
- **Automated testing**: `npm test` executed `5` test files (`34/34` tests passing) with isolated temporary SQLite databases, including closing and reopening DB files to prove disk persistence, optimistic concurrency (`409 VERSION_CONFLICT`), `415 UNSUPPORTED_MEDIA_TYPE`, node-bomb `.md` import `400`, dedicated `PATCH` `429` limiter, Unicode/emoji, and `/api/health` `503`.
- **Production build**: `npm run build` compiled `dist/` (`index-*.js` `448.64 kB`, lazy `DocumentEditor-*.js` `342.74 kB`, zero Vite warnings) and `dist-server/`.
- **Live browser QA**: Verified compiled production builds end to end across `390x844`, `768x1024`, `1024x768`, and `1440x900` viewports, checking dashboard sections, search, TipTap editing & reload persistence, account switching, viewer lock, `.md` upload, sharing grant/update/validation/Escape close, delete confirmation, `404`/`403` cards, CSP headers (`0` violations), console errors (`0`), lazy chunk loading, deterministic mid-flight autosave race (`2200ms` delay proxy), `500` no-retry-loop check, real `409 VERSION_CONFLICT` recovery, and full E2E user journey.
- **Git & secret inspection**: Verified `git ls-files`, `git status --ignored -s`, `git grep` secret scan, and server `console.*` log statements.

## What I Personally Decided and Learned

- **Prioritization beats feature count**: Keeping the stack simple (single Express service, TipTap JSON, SQLite, transparent demo auth) created time for real security hardening, outage recovery, accessibility polish, and 28 meaningful tests.
- **Never trust green unit tests alone**: Running live browser QA with actual screenshots caught defects that TypeScript and unit tests missed: native `<select>` double arrows, `orderedList` `attrs.type` failing `.strict()` validation, mobile header overflow, and `/` leaking into the search input on `keydown`.
- **Keep AI output under explicit gates**: Breaking work into focused phases (build, deploy audit, security audit, UX polish, QA regression, docs) and inspecting real diffs, dependency advisories, and git state prevented blind commits, premature pushes, and overstated claims.
