# CollabDocs QA Regression & Edge-Case Test Report

- **Date**: 2027-01-01
- **Environment**: Local Windows (`Node v24.21.0`, `npm 11.19.0`), Vitest `3.2.7`, Supertest `7.0.0`, Vite `6.4.6`, compiled production server (`dist-server/server/index.js`) with isolated temporary SQLite databases.
- **Result Summary**: **34/34 automated tests passed** across 5 test files; `npm run typecheck` and `npm run build` passed cleanly with zero Vite chunk warnings; deterministic proxy QA verified mid-flight autosave race safety (`RACE-A` -> `RACE-A RACE-B` flushed before navigation), single-shot `500` failure (no endless retry loop), real `409 VERSION_CONFLICT` (`Reload latest`), full E2E user journey, SQLite `WAL`/`FK`/`CHECK`/`integrity_check`, and all 4 viewports (`390`, `768`, `1024`, `1440`).

## Automated Verification Executed

| Command | Result | Details |
| --- | --- | --- |
| `npm run typecheck` | **PASS** | `tsconfig.json` and `tsconfig.server.json` (0 errors). |
| `npm test` | **PASS** | `5/5` files, `34/34` tests passed in `1.83s`. |
| `npm run build` | **PASS** | `index-*.js` (`448.64 kB` / `141.55 kB` gzipped) + lazy `DocumentEditor-*.js` (`342.74 kB` / `104.30 kB` gzipped) + `dist-server/`. Zero chunk warnings. |

### Test Suite Breakdown

- `tests/fileImport.test.ts`: **2 passed** (Markdown headings/emphasis/lists conversion; literal plain-text `.txt` handling)
- `tests/frontendUtils.test.ts`: **3 passed** (initials, relative/clock times, word count with lists/`hardBreak`, TipTap-to-Markdown export, structured `ApiClientError` + non-JSON `502` handling)
- `tests/regression.test.ts`: **10 passed** (empty/whitespace/>120-char titles, empty `PATCH {}`, rename preserving `contentJson`, `404` across all doc/share routes, snake_case `owner_id` spoofing, case-insensitive email auth & sharing, private-doc list isolation, editor revoke/share denial, cascade share delete + deleted starter doc non-resurrection after restart, sharing permission + rich-text survival across DB reopen, missing file, invalid UTF-8, `.docx`, double extension `.md.exe`, UTF-8 BOM + CRLF, invalid title override, malformed inline Markdown, `409 VERSION_CONFLICT` + monotonic timestamps, `415 UNSUPPORTED_MEDIA_TYPE`, Unicode/emoji + duplicate titles + 180-char filename truncation + share downgrade/double-revoke, `/api/health` `503` when DB closed)
- `tests/api.test.ts`: **7 passed** (health SQLite probe, seeded demo users, `401` missing header, rich-text create/persist/reopen, plain-text search excluding JSON keys, `ownerId` spoofing, viewer/editor/owner/non-collaborator lifecycle, share validation, `.md`/`.txt`/`.exe`/empty/null-byte/oversized uploads)
- `tests/security.test.ts`: **12 passed** (security headers, CSP, strict CORS allowlist, `429` rate limit, conflicting/oversized auth headers, private-doc IDOR across 6 endpoints, SQLi params/search bounds, deep nesting/disallowed nodes/`attrs`/mass assignment/control chars, TipTap `orderedList` `attrs.type` regression, `413` oversized JSON, traversal filename validation, disguised PDF/ZIP/ELF, bad MIME, inert `<script>` prose, no stack traces, node-bomb `.md` import `400`, dedicated `PATCH` `429` limiter)

## Scenario Coverage Matrix

### Documents
| Scenario | Verification | Result |
| --- | --- | --- |
| Create, rename, edit, save, reopen | `tests/api.test.ts`, `tests/regression.test.ts`, live browser QA | **PASS** |
| Refresh browser while viewing saved document | Live browser QA (`/docs/doc-q1-roadmap` full reload) | **PASS** |
| Search documents (title, body prose, owner; no JSON key match) | `tests/api.test.ts`, live browser QA (`"Roadmap"`, empty state, `Escape` clear) | **PASS** |
| Delete documents (confirmation + cascade shares) | `tests/regression.test.ts`, live browser QA | **PASS** |
| Empty, whitespace, >120-char titles & empty `PATCH {}` | `tests/regression.test.ts` | **PASS** |
| Non-existent document ID (`404`) across all routes | `tests/regression.test.ts`, live browser QA (`/docs/doc-nonexistent-999`) | **PASS** |

### Permissions
| Scenario | Verification | Result |
| --- | --- | --- |
| Owner can edit, delete, and share | `tests/api.test.ts`, live browser QA | **PASS** |
| Editor can edit, cannot delete, share, or revoke | `tests/api.test.ts`, `tests/regression.test.ts`, live browser QA | **PASS** |
| Viewer can read, cannot edit (API `403` + UI lock) | `tests/api.test.ts`, `tests/regression.test.ts`, live browser QA | **PASS** |
| Unauthorized user cannot access private docs (`403` & hidden from list) | `tests/security.test.ts`, `tests/regression.test.ts`, live browser QA (`/docs/doc-weekly-sync` as Rahul) | **PASS** |
| Spoofed `ownerId` and `owner_id` rejected (`403`) | `tests/api.test.ts`, `tests/regression.test.ts` | **PASS** |
| IDOR attempt by changing document ID | `tests/security.test.ts` (all 6 endpoints return `403`) | **PASS** |

### Upload
| Scenario | Verification | Result |
| --- | --- | --- |
| Valid `.txt` and `.md` uploads | `tests/api.test.ts`, `tests/fileImport.test.ts`, live browser QA (`release-notes.md`) | **PASS** |
| Empty / whitespace-only / missing file | `tests/api.test.ts`, `tests/regression.test.ts` | **PASS** |
| Unsupported extensions (`.exe`, `.docx`, `.md.exe`) | `tests/api.test.ts`, `tests/regression.test.ts` | **PASS** |
| Oversized uploads (`413`) | `tests/api.test.ts` | **PASS** |
| Invalid UTF-8 bytes (`400 INVALID_ENCODING`) | `tests/regression.test.ts` | **PASS** |
| Malformed content (null bytes, PDF/ZIP/ELF headers, unclosed Markdown, BOM/CRLF) | `tests/security.test.ts`, `tests/regression.test.ts` | **PASS** |

### Persistence
| Scenario | Verification | Result |
| --- | --- | --- |
| SQLite data survives DB close/reopen & server restart | `tests/api.test.ts`, `tests/regression.test.ts`, live outage restart QA | **PASS** |
| Deleted starter docs do not resurrect on restart | `tests/regression.test.ts` | **PASS** |
| Rich-text formatting survives refresh & restart | `tests/regression.test.ts`, live browser QA | **PASS** |
| Sharing permissions (`viewer`/`editor`) survive restart | `tests/regression.test.ts` | **PASS** |

### Frontend & Recovery
| Scenario | Verification | Result |
| --- | --- | --- |
| Loading states, `404` & `403` error cards, live switch recovery | Live browser QA (`http://localhost:3096`) | **PASS** |
| Save failure recovery (live `ERR_CONNECTION_REFUSED` outage) | Stopped backend -> edited `Q1 Product Roadmap` -> saw `Save failed. Retry` & edit-retention banner -> clicked `Documents` -> `Unsaved changes could not be saved` dialog blocked exit -> clicked `Stay and retry` -> restarted server on same SQLite DB -> clicked `Retry save` (`PATCH 200`, `Saved`) -> full reload persisted `"QA-OUTAGE-RECOVERY"` | **PASS** |
| Dialog close & keyboard behavior (`Escape`, validation errors) | Live browser QA (`UploadDialog`, `ShareDialog` empty/invalid/self-share + `Escape`) | **PASS** |
| `/` search shortcut focuses empty input | Caught literal `"/"` bug, fixed by focusing on `keyup`, rebuilt and re-verified live (`focused: true`, `inputValue: ""`) | **PASS** |
| Autosave race condition (`2200ms` delayed `PATCH` + edit + navigate away) | QA proxy (`http://localhost:3093`): `PATCH #1` (`RACE-A`, `delayed-2200ms`) resolved `200`, `PATCH #2` (`RACE-A RACE-B`) fired `9ms` later and resolved `200` before returning to `/`; both persisted on reopen and reload | **PASS** |
| Injected `500` autosave failure (no retry loop, no false `Saved`) | QA proxy (`fail500`): exactly 1 `500` `PATCH` fired over 4s, status showed `Save failed. Retry`, `Unsaved changes could not be saved` dialog blocked leaving | **PASS** |
| Real `409 VERSION_CONFLICT` handling & recovery | Rahul updated doc externally via API (`200`); Sonu's stale edit got `409`, preserved `CONFLICT-DRAFT`, showed `Reload latest`, and clicking it restored Rahul's title and cleared the banner | **PASS** |
| Full E2E user journey (Create -> Bold -> Reload -> Share Viewer -> Switch -> Upgrade Editor -> Revoke -> Delete) | Live browser QA (`http://localhost:3093`) | **PASS** |
| SQLite integrity (`WAL`, `FK`, `CHECK`, `integrity_check`, restart persistence) | Node DB probe: `wal`, `foreign_keys=1`, `busy_timeout=5000`, `integrity_check=ok`, FK/CHECK enforced, restart persisted | **PASS** |
| Responsive layouts (`390x844`, `768x1024`, `1024x768`, `1440x900`) | Live browser QA (`http://localhost:3094`): `0` overflowing elements across all 4 viewports; mobile action row single line (`333.85px <= 390px`), header switcher right edge `359.2px <= 390px` | **PASS** |

## Bugs Discovered & Fixed Across QA / Audit Passes

1. **`/` search shortcut leaked literal `"/"` into the search input** (`src/components/Dashboard.tsx`): Focusing synchronously in `keydown` (and even via `setTimeout(..., 0)`) still allowed synthetic/browser text insertion of `"/"` into `#document-search-input`. Fixed by calling `preventDefault()` on `keydown` and moving `focus()` to `keyup`; re-verified live (`inputValue() === ""`).
2. **TipTap v2 `orderedList` `attrs.type` rejected by `.strict()` schema** (`server/schemas.ts`, caught in CSP live check): Fixed by adding `type: z.enum(['1', 'a', 'A', 'i', 'I']).nullable().optional()` and added a regression test in `tests/security.test.ts`.
3. **Prior UI polish bugs fixed & verified**: Native `<select>` double chevrons and mobile header overflow (replaced with Radix `DropdownMenu` and `Select`), duplicate search clear `X` button, `Normal text` toolbar highlight inside list items, mobile `390px` editor action-bar wrapping (trash icon row alignment), and Render `npm ci --include=dev && npm run build` build command.

## Known Limitations

- **No React DOM / Playwright CI test runner**: Frontend unit tests cover pure helpers (`src/lib/`), while UI interactions were verified via manual/browser-subagent live QA rather than committed Playwright E2E specs.
- **Demo authentication only**: `X-Demo-User-Id` / `X-Demo-User-Email` is intentionally mock auth for assessment review, not production security.
- **Single-instance SQLite & rate limiter**: Appropriate for a single Render web service with a persistent disk at `/var/data`, not horizontal multi-replica scaling.
- **Vite bundle size warning**: Main JS chunk is `788.58 kB` minified (`244.74 kB` gzipped) because TipTap/ProseMirror loads eagerly.
- **Dependency advisory tracked**: `zod < 4.6.6` (`GHSA-mrhx-c7xc-m3w5`); mitigated by pre-Zod iterative bounds checks, deferred major upgrade to Zod v4.
- **Live Render deployment verified (`https://collabdocs-cdcj.onrender.com`)**: Verified `/api/health` (`200`), security headers, SPA refresh, RBAC (`401`/`403`/`415`/`404`), create/bold/save/refresh, `.md` upload, share/viewer/editor/revoke/delete, `390x844` mobile layout, `0` console errors, and `0` CSP violations. Free-tier instance uses ephemeral SQLite (resets on sleep/redeploy).
