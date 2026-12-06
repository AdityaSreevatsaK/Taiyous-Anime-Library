# Test strategy and quality gates

## Commands
Node 22+: `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, `npx playwright install chromium`, `npm run test:e2e`. CI verifies typecheck, Vitest and a real Chromium run with keyboard and 320/375/390/768/1280px viewport tests. See [validation status](VALIDATION_STATUS_2026-11-18.md) for exact results.

## Unit coverage added
- Canonical immutable anime/season/episode IDs and cross-series collision detection.
- Out-of-order episode rows, non-unique printed numbers, OVAs, specials and re-release links.
- Missing episodes, unknown official totals and distinct series sharing a title.
- Watch/unwatch individual episodes without filling gaps, duplicate set entries, invalid IDs and other-series mutation rejection.
- Explicit status changes; unwatching while complete prevents stale complete indication, but never backfills.
- Per-series known watched counts, unknown progress IDs retained for future reconciliation.
- Ratings within 1–10, tag de-duplication and comments handled as React text.

## Automated browser coverage (Playwright; 9 passed on run 44317525755)
1. Chromium checks for horizontal overflow at 320, 375, 390, 768 and 1280px. Manual contrast and touch-target review is still required.
2. Tab through the catalogue, choose series by Enter/Space, change filters by keyboard, open each season via Enter/Space, toggle checkboxes and edit notes. Focus rings must be visible.
3. Confirm a filtered-out selected series does not leak data across series; refresh resets all in-memory edits as clearly stated.
4. Verify screen-reader announcement for status, checkboxes, counts and empty results. Check high contrast and reduced motion.
5. Simulate unknown episode totals, absent episodes and re-releases. Confirm no network requests for metadata, images or private providers.

## Future release gates
Runtime import validation, error/loading/offline behaviour, real-device/browser automation, revision-conflict integration tests, authorisation/CSRF/security tests, dependency audit and backup restore. No deployment without owner approval.

Vitest is deliberately scoped to `src/` and Playwright to `e2e/`; never let the two runners discover each other's tests.

Evidence: [GitHub Actions 44317525755](https://github.com/AdityaSreevatsaK/Taiyous-Anime-Library/actions/runs/44317525755). An automated viewport pass does not substitute for manual device and assistive-technology verification.


## Persistence foundation tests
`src/domain/library.test.ts` tests versioned round trips, season ratings, malformed/oversized data, identity and reference checks, cycles, unsafe URLs and revision conflicts. IndexedDB transaction and cloud integration tests remain required before private release.

## Journal branch tests
Playwright verifies isolated local saves/reload, sample CSV row selection, compressed native XLSX worksheet selection, private-mode fail-closed behaviour, mocked private transport, reversible archive and responsive/keyboard controls. Vitest covers runtime validation, season grouping, provider normalisation, OAuth mock state/owner/session isolation and D1 adapter mock semantics. `npm test` also runs Node 22 SQLite migration checks. Real Cloudflare and Hugging Face staging remain independent release gates.

Further coverage: collection reparenting and cycle rejection, favourite preservation, generated episode identity, known/unknown runtime, OAuth throttling, actual SQLite rate-window reset, and Playwright collection management and conflict recovery. CI remains synthetic and cannot verify the actual Cloudflare edge, Hugging Face consent or cross-device production storage.

## Metadata enrichment increment
Synthetic tests cover exact-match ambiguity, provider identity, episode listing counts, allowlisted artwork, rating provenance and preservation of personal progress through snapshot round trips. TVmaze requests require an authenticated owner and share the existing 12/minute rate limit. Live provider coverage, image availability and owner review remain release checks. No real personal titles in CI.

Catalogue regression gates cover keyboard selection, detail navigation, responsive overflow at five widths, personal-workbook round trips and source ratings versus explicit watched episodes. The enrichment browser test simulates HTTP 429, pauses after a durable save, reloads, resumes and checks the uncertain-match queue and private rating. All journal records in these tests are synthetic.

The background enrichment regression runs with npm test against disposable SQLite and synthetic provider responses. It checks archive exclusion, retention of personal fields, idempotent retries and concurrent revision conflicts.

## Background-enrichment release evidence

For PR #14 CI builds the production baseline at `406189f` and candidate with the same pinned reference and dependencies. `node scripts/verify-release.mjs /path/to/built-baseline` runs three alternating cold Chromium trials on 200 fictional linked records using identical 80 ms latency and 1.25 MB/s download limits. It records first visible cards, visible community scores, actual reference response bytes, startup and post-search request paths, and captures signed-out layouts at 390px and 1860px. Review the evidence artifact and its screenshots before merging; these synthetic timings are not production latency. No live private API or provider writes are made. The production authentication and live enrichment checks remain separate.

The responsive header uses a local scalable castle panorama on desktop and retains the original 375px portrait as a masked foreground; mobile keeps the native-width portrait. The release evidence script checks the actual CSS-selected asset and desktop coverage, prevents portrait upscaling and captures fresh screenshots. Visual review is still required. PR #14 also checks the presence (not values) of the four required Actions secrets from a trusted same-repository pull request. A missing name fails that release gate; no credentials are passed to the check and no database or provider requests are made.

## Editorial detail navigation (issue #15)
Browser gates cover stable opaque fragment links, history Back/Forward, refresh, missing IDs, fail-closed private detail links, collapsed secondary controls and catalogue/detail widths 320/375/390/768/960/1280/1860. Existing domain and journal checks continue to cover personal annotations, archive and revision conflicts. CI and visual preview inspection remain release requirements.

Release evidence now includes exact Pages HTML and JS/CSS asset comparison, signed-out API rejection and read-only browser screenshots at 320/390/768/960/1280/1860. Screenshots use fictional or intercepted synthetic data only. An inaccessible/mismatched preview is not a release pass. The reference benchmark compares the current PR to its exact base, preserving compact-payload checks.

## Autosave and catalogue scaling
Import tests wait for the durable autosave status and reload the stored journal rather than racing the manual-save button. The explicit manual-save test remains. A 125-title fictional catalogue checks bounded 60-card batches, keyboard focus on newly revealed cards and search over all records. Background enrichment verifies the configured owner row and consistent read revision before updating missing metadata; a missing owner is an error, not a successful zero-result run. Existing daily/manual master enrichment also runs after changes to its own code or workflow, with the same revision and privacy safeguards.

## Release acceptance hardening
Browser checks cover first keyboard Tab to the skip link, native brand links, genre navigation, offline draft edits with reconnect autosave, and a late visibility refresh racing an unsaved edit and a server revision conflict. The deployed gate checks application CSP/frame/referrer/content-type headers, private API no-store/CSP, signed-out reads and invalid unauthenticated or cross-origin writes (no credentials or valid data). The locked npm dependency audit gates high/critical vulnerabilities. These checks do not replace assistive technology, authenticated live-device testing or human visual acceptance.

## Private-only entry
Production root loads the authenticated journal; 401 initiates a single automatic OAuth attempt per pending ten-minute attempt, and explicit sign-out leaves a manual sign-in link. The callback returns to the canonical root and restores a validated opaque detail fragment from short-lived tab storage. No credentials or journal records are stored there. Browser tests exercise existing session, legacy bookmark, automatic login, return navigation, failed-attempt fallback and logout. Deployed-build tests intercept the API and login navigation, verify that legacy/demo/local flags cannot activate production fixtures, and keep actual signed-out API security checks independent. Local development fixtures are now explicit `/?demo=1`.

## Editorial home and catalogue
Private-only root renders the cover-led editorial overview from the authenticated snapshot. Dedicated `/all-anime` refreshes and navigates independently; global search and shelf links filter the same complete catalogue; native title fragments remain compatible. CI verifies home, catalogue and detail across six viewport widths on the exact Pages deployment using fictional intercepted records and covers. The benchmark measures the dedicated full catalogue against its exact pre-home base. OAuth return route and private-only access remain covered.

## Navigable private views
Tests cover canonical shelf paths, combined filters, Unicode and duplicate title IDs, invalid/unknown destinations, legacy details, new tabs, refresh, Back/Forward and restoring filtered routes after OAuth. Production checks fetch every new route shell with no-store and validate the same exact asset hashes and owner-only API boundary. No private title or filter values enter request paths.

Catalogue polish checks: score rounding and zero/unrated distinction, title jackets for absent and failed artwork, favicon bytes/MIME, native disclosures and Escape/outside click, manual save and sign-out, shelf-preserving clear filters, spaced grid/list controls and overflow at six deployed viewport widths. Verify cover recovery still counts provider-linked artwork rather than generated jackets. No private writes for visual tests.

### Delayed Pages deployments
The exact-commit Pages verifier allows up to twelve minutes for provider readiness and reports the current matching deployment state during retries. It still requires matching HTML, JS/CSS, favicon and all security and browser checks. The CI job has a twenty-minute bound; reruns replace their synthetic evidence artifact rather than conflicting with the preceding attempt. A provider outage must not be treated as a passing deployment check.

Editorial detail release checks cover responsive hero and two-column panels, provider counts separate from personal records, unknown counts, specials and reviewed provider-ID corrections. The existing owner-authorised enrichment can fill only missing linked-provider season summaries with validated counts; it retains the revision guard and never edits season tracking IDs, progress or notes. Tests exercise malformed provider identity and duplicate episodes; deployed synthetic fixtures verify visible counts without private writes.

Detail layering regression: actual pointer hit-testing of both header disclosures at five browser widths and all deployed screenshot widths; trial clicks ensure the artwork cannot intercept sign-out or management controls. Scope repeated season labels to the personal tracking region and use exact rating labels. The Node enrichment count test is an explicit CI gate.

Security regression gates: redacted pinned Gitleaks history and build scans, public build file policy, moderate+ dependency audit, request rejection before D1, invalid/expired/wrong-owner session tests, cross-origin OAuth callback compatibility and authenticated multi-session revocation. Deployed probes use only malformed or unauthenticated requests; never test flood traffic against production or access personal records. Full account/edge configuration and real identity sign-in remain operational checks.
