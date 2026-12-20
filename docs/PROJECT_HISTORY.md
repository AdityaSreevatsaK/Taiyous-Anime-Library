# Product vision, evolution and lessons

The goal is a private, independent, zero-cost-first viewing journal in the Taiyou media ecosystem, not a streaming app. Import an existing workbook across all sheets; merge duplicates by normalised title, preserve original opinions, rewatch and ending values, interpret Koi Content as Romance Tag, use explicit yellow highlighting for favourites, and track watching via stable season/episode identities. The owner prioritises a polished Novel-like UI, direct private access, a long continuous six-column desktop catalogue, important information first and detailed information on demand. Hub links are navigation only.

## Milestones (historical, not current status)
| Date | PRs | Evolution |
| --- | --- | --- |
| 18 Nov | #1–2, #5–6 | Synthetic episodic domain, stable identity, initial preview; GitHub Pages retired in favour of Cloudflare Pages. |
| 29 Nov | #7–8 | Private OAuth/D1, import, episode tracking, collections; Workers redirect-mode compatibility correction. |
| 1–4 Dec | #9–14 | All-sheet workbook and review, TVmaze and pinned reference enrichment, covers and resumable checkpoints; move routine metadata work to scheduled Actions. |
| 5–6 Dec | #16–24 | Private-only entry, auto sign-in, editorial navigation/details, accurate season guide, security hardening and initial docs reconciliation. |
| 9–13 Dec | #25–27 | Bounded three-way concurrent-edit reconciliation, theme-aware native scrollbar, viewport cover admission. |
| 14–18 Dec | #28–30 | Novel-style controls/palettes/analytics, explicit tag/collection editors and notifications; production-only CI; continuous scrolling restored, footer, six-column desktop cap, centred diamond loading, full-width header and local advanced search. |

## Lessons and decisions
- Workers does not support redirect mode error; manual redirect plus reject non-success preserves credential containment. Keep OAuth state/PKCE and owner verification, not permissive redirects.
- Never treat external provider season counts as watched episodes; validate franchise corrections (Wagnaria!! original versus spin-off) while retaining raw source values.
- Bulk retrieval and lazy images solve different problems. Individual JPEG downloads are expected for visible uncached covers; per-title metadata API fan-out is not. Scheduled enrichment avoids startup dependency on metadata providers.
- Shared sibling React keys caused duplicate controls after a rating update in PR #28. Use stable unique sibling keys; regress after state updates, do not merely change test selectors.
- PR preview verification timed out because previews were deliberately disabled. Replace with local production-build verification, retain exact live master verification and required quality protection. Never bypass a failing gate.
- Pagination introduced during parity work conflicted with the owner's continuous-scroll requirement; PR #29 removed it. PR #30 established the six-column ceiling and actual Novel startup/header/search reference. Compare real reference components and screenshots, not loosely similar redesigns.
- CI screenshots with fictional snapshots and signed-out live probes do not establish actual owner sign-in, production-data quality, device recovery or user acceptance. Record evidence scopes independently.

Current state and exact evidence: [release status](RELEASE_STATUS.md). Canonical implementation contracts: [architecture](ARCHITECTURE.md), [data contracts](DATA_CONTRACTS.md), [design system](DESIGN_SYSTEM.md). Pending decisions: [roadmap](ROADMAP.md). Historical ADRs remain unchanged.
