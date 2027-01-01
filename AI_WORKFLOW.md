# AI-Native Workflow Note

## AI Tools Used

- **Antigravity (Gemini Helium)** as the primary agentic coding assistant inside the local workspace for scaffolding, full-stack implementation, test authoring, live browser QA delegation, and documentation drafts.
- **Built-in Browser QA Subagent** for automated click-through verification against the compiled production server (`http://localhost:3001`) at desktop (`1280x800`) and mobile (`390x844`) viewports.

## Where AI Materially Sped Up the Work

1. **Rapid full-stack vertical slice**: Scaffolding Vite + React 19 + Tailwind CSS v4 + TipTap + Express 4 + `better-sqlite3` + Zod + Vitest in one coherent project structure with strict TypeScript configs for both client and server.
2. **Backend validation and test matrix**: Quickly generating thorough Supertest integration tests against isolated temporary SQLite databases, including closing and reopening the database file to verify disk persistence rather than in-memory state.
3. **Structured Markdown-to-JSON conversion**: Writing the constrained `.txt` and `.md` parser converting headings, bold, italic, `<u>` underline tags, bullet lists, and ordered lists straight into TipTap ProseMirror JSON nodes.
4. **Live UI regression detection**: Delegating a systematic click-through pass to catch subtle browser rendering issues (native `<select>` rendering quirks, duplicate search clear button, and mobile viewport overflow) before wrapping up.

## AI-Generated Output Changed, Caught, or Rejected

Reviewing code, dependency warnings, and rendered screenshots caught several concrete issues that were fixed immediately:

1. **Upgraded deprecated `multer` 1.x to `multer` 2.x**: The initial `package.json` specified `multer@^1.4.5-lts.2`, which raised an npm deprecation and vulnerability warning during install. Upgraded to `multer@^2.0.2` before verification.
2. **Aligned `@types/express` with Express 4**: The initial draft mixed `express@^4.21.2` with `@types/express@^5.0.0`, which can introduce subtle middleware type mismatches. Pinned `@types/express@^4.17.21` to match runtime behavior.
3. **Fixed relative import path in `server/services/contentUtils.ts`**: Caught and corrected `../shared/types.js` to `../../shared/types.js` for NodeNext server compilation.
4. **Replaced native `<select>` controls after live screenshot inspection**: Although native `<select>` elements looked fine in JSX, live browser screenshots revealed double dropdown chevrons, misaligned text baselines, and a `234px` header switcher overflowing a `390px` mobile screen. Replaced them with accessible Radix `DropdownMenu` (account switcher) and Radix `Select` (sharing permission controls).
5. **Removed duplicate browser-native search clear `X`**: Added CSS rules hiding `::-webkit-search-cancel-button` so only the custom accessible clear button renders inside the search field.
6. **Fixed TipTap `Normal text` toolbar highlight inside lists**: Live screenshots showed both `Text` and `Bullet list` highlighted when the cursor sat inside a list item paragraph. Updated the active check to exclude `bulletList` and `orderedList` parents.
7. **Fixed mobile editor wrapping**: Tightened padding/wrapping in `DocumentEditor.tsx` and made the `Save` button label collapse gracefully below `440px` so the trash icon no longer wraps onto an orphan row on narrow phones.
8. **Avoided unsafe raw HTML parsing and SQL JSON `LIKE` false positives**: Rejected `innerHTML` / raw HTML Markdown conversion in favor of pure ProseMirror JSON nodes, and replaced SQL `LIKE` on `content_json` with extracted plain-text search so queries like `"bulletList"` never falsely match structural JSON keys.
9. **Kept scope disciplined**: Deliberately skipped complex extras (real-time WebSockets/CRDTs, `.docx` binary parsing, full auth/OAuth, commenting) so P0/P1 requirements shipped cleanly and verified.

## Verification Discipline

Every claim in this submission was verified locally against real execution:

- **Type checking**: `npm run typecheck` passed cleanly on both `tsconfig.json` and `tsconfig.server.json`.
- **Automated tests**: `npm test` executed Vitest (`tests/fileImport.test.ts` and `tests/api.test.ts`), passing `9/9` tests across two files using isolated temporary SQLite databases (reopening the file on disk to prove persistence).
- **Production build**: `npm run build` compiled both the Vite frontend bundle (`dist/`) and the NodeNext Express server (`dist-server/`).
- **Live end-to-end browser QA**: Verified the production server (`http://localhost:3001`) across dashboard loading, demo user switching, search filtering and empty states, rich-text editing and full-page reload persistence, viewer read-only enforcement, `.md` file upload, sharing grant/update/Escape close, delete confirmation, zero console errors, and `390x844` mobile layout bounds.
- **No fabricated artifacts**: Deployment URLs, video walkthrough links, and any unverified external steps are explicitly marked as placeholders in `SUBMISSION.md`.
