# Current test strategy and release gates

Use Node 22+; CI uses Ubuntu 24.04 and pinned actions. Run `npm ci`, `npm run typecheck`, `npm test` (Vitest src tests plus Node script tests), `npm run build`, `npx playwright install --with-deps chromium firefox webkit`, `npm run test:e2e`. Run `node --test scripts/season-counts.test.mjs` for linked-provider count validation. Never let Vitest discover Playwright tests. No real personal data or paid API calls in CI.

## Quality workflow

1. Checkout full reachable history, no persisted credentials. Checksum-pinned Gitleaks history scan with no findings printed/uploaded.
2. Locked install, npm audit at moderate severity or higher, TypeScript, Vitest and Node migration/enrichment tests.
3. Build, Gitleaks dist scan and public-build file policy.
4. Full Chromium browser tests plus targeted native scroll-spine regression on Firefox and WebKit (Playwright's engine, not a physical Safari device).
5. Same-repository PR: exact-base synthetic benchmark. Both builds open /all-anime. Three alternating cold trials on 200 fictional records under equal network conditions; compare first cards, scores and reference bytes. No live latency claims.
6. PR: `node scripts/verify-pages.mjs --local-build` serves the exact production bundle on loopback, compares HTML, JS/CSS and favicon hashes, verifies private-only entry with mocked API, captures synthetic responsive screenshots at 320/390/768/960/1280/1860px and checks four themes and management destinations at 390/1860px. No Cloudflare preview deployment, credentials or live edge probes. Master push: `node scripts/verify-pages.mjs` verifies exact production Pages assets, route shells, live response/security headers and signed-out API rejection, then repeats the visual checks. A provider timeout or asset mismatch fails production verification. Production readiness deadline 12 minutes, job bound 20 minutes.
7. Master push only: check presence of four enrichment secrets, never values.
8. Upload synthetic evidence once per eligible run, after all checks: successful same-repository PRs retain one day; failures and successful master deployment evidence retain seven days; overwrite on rerun. Cancelled runs and fork PRs do not upload. No persistent npm cache; lockfile install remains mandatory. PR concurrency cancels superseded revisions only; master checks and serialized enrichment remain independent.

## Coverage

- Stable IDs, season/episode ownership, specials/OVAs, unknown counts, editions, no implicit watched history, annotations and collections.
- Strict v1 backup validation, size bounds, CSV/XLSX preflight and personal workbook conflict preview, archive, revision conflicts and disposable SQLite migration tests.
- Mocked OAuth state/PKCE, owner identity, expired/invalid sessions, one-time attempts, origin/fetch-metadata rejection, rate windows and all-device revocation. Live probes are unauthenticated or malformed and non-mutating; no flooding.
- Private-only entry including legacy flags, direct bookmarks, filter/shelf/collection routes, Back/Forward, refresh, new tabs, OAuth return, sign-out fallback.
- Autosave durability and conflict draft recovery, simulated offline/reconnect, stale visibility refresh protection, manual save.
- Editorial home/detail, continuous catalogue scrolling and full-library search, score rounding, missing/broken title jackets, favicon, compact controls and clickable disclosure layering; keyboard, focus, overflow and six responsive built-app widths, repeated on deployed production.
- Provider identity, uncertain matches, rate-limit pause/resume, metadata-only checkpointing, archive exclusion, season guide counts and reviewed franchise corrections; never infer tracked episodes.

## Release and acceptance

The GitHub Actions `quality` check must pass before squash merge. The owner removed the obsolete `Cloudflare Pages` preview requirement in December 2026; retain the branch protection rule, `quality` and other safeguards. Verify exact master deployment after merge and record actual CI results. Review synthetic screenshot artefacts for UI changes. Latest dated evidence is [release status](RELEASE_STATUS.md); [18 November record](VALIDATION_STATUS_2026-11-18.md) is historical only. Actual owner sign-in, real-device/manual assistive-technology review, live cross-device reconciliation, backup recovery and account/edge controls are not proven by synthetic tests. See issue #15 and security runbook. Do not mark unrun tests passed.

Concurrent-save regression: three-way merge by stable record keys, independent title and metadata changes, deletions, archive membership, overlapping conflicts, invalid cross-record references, bounded CAS retries and strict full restores. Browser fixtures exercise concurrent different-title saves and true conflicts; existing stale-read and repeated-409 recovery tests remain.

Scroll-spine regression: `npx playwright test e2e/scroll-spine.spec.ts --browser=all` (or each browser individually). Check current palette and test-only token changes across catalogue/detail views, inherited nested styling, Chromium gradient/glow/width, Firefox native colour fallback, native keyboard/wheel scrolling, forced-colour reset where supported and narrow viewport behaviour. WebKit tests cover token inheritance and scrolling; physical Safari, native pointer-drag appearance and mobile touch acceptance remain manual. No production JavaScript, private records or extra network requests are introduced.

For forced-colour and narrow-viewport tests, compare the computed native scrollbar values against a clean control document in the same browser/media mode. Also assert the authored high-contrast reset and exercise keyboard scrolling. Headless native painting can differ from a physical OS scrollbar; no app-side visibility override is introduced.

Cover network regression (`e2e/cover-requests.spec.ts`): mocked 125-title catalogue with recorded external image URLs; hold responses to check the four-slot limit, scroll to request a previously offscreen cover, assert no provider metadata calls, verify direct detail excludes hidden catalogue images and home loads three decoded hero candidates. Unit tests exercise queue release, cancellation and priority. Browser cache policy and real network transfer sizes are not asserted from synthetic routing.


## Unified interface regression coverage
The private catalogue renders all matching cards on a single scrollable page in grid and list mode. A separate 19-title fixture verifies actual first-row column counts at every Novel Library breakpoint, widths up to 2560px, the 1760px grid maximum, absence of horizontal overflow, all entries retained, and reversible single-column list mode. The catalogue ignores legacy page fragments, preserves tag/filter routes and excludes analytics and maintenance panels from ordinary browsing. A 125-title fixture verifies access to the final title without page controls, the full count, footer attribution and Hub link, and search across the complete catalogue. Cover requests remain viewport-gated with at most four in flight. Tests cover theme selection and reload persistence, personal rating labels, reversible tag chips, management route history, continuous catalogue scrolling and confirmed action notifications. Provider season guides and personal episode tracking share one visual section without inferring watched history or merging identifiers. Existing synthetic privacy, conflict, cover concurrency and deployment checks remain mandatory. Real authenticated owner acceptance and artwork resolution measurement remain separate from synthetic CI.

Startup regression holds a synthetic library response, verifies the centred diamond, exact Plum palette, four viewport sizes, no pre-auth catalogue or banner artwork, and immediate transition after release. Error and manual sign-in remain tested. The release benchmark's superseded sign-in banner assertions are replaced with full-viewport centring and no-artwork assertions; the exact-base catalogue performance comparison is unchanged.

Advanced search regression checks mandatory title/alias even under OR, rating ranges, comment filters, clear/reset, shared global query, private fragment reload, result detail links and back navigation, no per-title metadata requests, full-width header alignment and responsive overflow. Live and local-build route/security verification includes /advanced-search, with synthetic screenshots at 390 and 1860px.

Session and save recovery regression (`e2e/session-recovery.spec.ts`): expiry and cross-tab sign-out clear clean tabs, unsaved edits survive expiry and save after signing in again, a retry after expiry cannot overwrite newer data, typing continues during a held save and is saved afterwards, and a temporary failure shows an in-viewport status and retries. Unit tests cover the bounded retry schedule, `Retry-After`, failure classification, draft rebasing and the sign-out signal. All API responses are mocked; the real OAuth return and expiry of a live session need owner acceptance.
