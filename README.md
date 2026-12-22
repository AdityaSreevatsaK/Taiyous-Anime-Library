# Taiyou's Anime Library

A private, owner-authenticated anime catalogue and viewing journal built with React, TypeScript, Cloudflare Pages Functions and D1. Hugging Face OAuth provides identity, not data storage. No video acquisition, hosting or playback.

[Open Anime Library](https://taiyous-anime-library.pages.dev/) · [All Anime](https://taiyous-anime-library.pages.dev/all-anime) · [Documentation index](docs/README.md)

## Using the library

- Desktop native scrollbars use a palette-aware glowing spine; touch, narrow screens and high-contrast settings retain system controls.
- Home presents curated covers, watching titles, shelf counts, an editorial journal and genre/collection discovery. All Anime provides full-catalogue search, genre/sort controls, optional filters, grid/list layout and a single continuously scrollable catalogue with viewport-gated covers. The responsive grid follows the Novel Library with a six-column desktop maximum; smaller screens use two to five columns.
- The full-width two-row header, centred diamond startup, compact cloud control and centred creator footer follow the Novel Library reference. Advanced search (`/advanced-search`) combines titles/aliases, comments, ratings, tags, genres, collections, watch status, romance, ending, rewatch value and favourites locally, using all/any optional filters. Only the title query survives via the private URL fragment; other criteria are page-local.
- Existing sessions open the private journal; otherwise the app attempts Hugging Face sign-in once and offers a manual fallback. There is no public production demo.
- Anime information presents an artwork-led hero, synopsis, details, provider season/episode counts and separate personal tracking. Missing or broken artwork uses a branded title jacket; community ratings display at most one decimal without changing stored values.
- Watch status, personal ratings, favourites, notes, tags, collections, season annotations and explicitly watched episodes belong to the private journal. Provider counts never mark episodes watched.
- Cloud settings contains manual save, sign out and sign out all devices. Master controls contains add anime, collection management, import/restore, archive, viewing statistics, metadata maintenance and export backup. Charcoal, Plum, Sage and Sepia are selectable device-local themes.
- Changes autosave with revision guards. Independent concurrent edits reconcile automatically; overlapping conflicts preserve unsaved drafts for export or explicit reload. Fields stay editable during a save, and temporary failures retry a limited number of times. If the session ends, unsaved edits stay in the tab: sign in again in a new tab, then retry the save. Offline private edits survive only in the open tab; export before closing or refreshing.
- Import Excel/CSV through Import / restore; review the merged preview and resolve conflicts. JSON is the versioned backup format. Archive is reversible.

## Bookmarkable navigation

Home (`/`), All Anime (`/all-anime`), Currently Watching (`/currently-watching`), Plan to Watch (`/plan-to-watch`), Completed (`/completed`), On Hold (`/on-hold`), Dropped (`/dropped`), Favourites (`/favourites`) and Archive (`/archived`) have native links. Genres (`/genres#genre=Fantasy`), collections (`/collections#collection=…`), tags (`/tags#tag=…`), viewing statistics (`/analytics`), metadata maintenance (`/maintenance`), advanced search (`/advanced-search`) and anime information (`/anime#anime=…&title=…`) support bookmarks, refresh, new tabs and Back/Forward. Personal search/filter values and opaque IDs stay in client-only fragments, not CDN request paths. Legacy private URLs and detail fragments remain compatible; OAuth restores validated destinations.

## Metadata and covers

Browsing reads the authenticated D1 catalogue in bulk, not one metadata request per title. The reference scores and deferred index are shared compressed files. Covers use the stored provider URLs, a viewport gate and a maximum of four admitted image loads; hidden catalogue cards do not start downloads on detail routes. The home gallery starts three candidates and tries replacements only on failure. Browser HTTP caching is retained; cold visible covers still require individual image requests. No private catalogue is persisted to disk.

The pinned Anime Offline Database 2026-27 reference and owner-confirmed TVmaze links supply optional metadata. Master controls → Metadata and cover maintenance opens foreground enrichment, missing-cover recovery and uncertain-match review. Keep the tab open during foreground enrichment; outcomes are checkpointed and work can resume. The daily background workflow fills missing unique reference links, years, artwork and season summaries for already linked provider IDs, preserving owner fields. Uncertain matches remain reviewable. See [metadata decisions](docs/adr/010-catalogue-enrichment.md) and [operations](docs/OPERATIONS.md).

## Development

Node.js 22+ and Git; CI uses Node 22 on Ubuntu 24.04.

```sh
npm ci
npm run typecheck
npm test
npm run build
npx playwright install --with-deps chromium firefox webkit
npm run test:e2e
npm run dev
```

Open `/?demo=1` on the localhost Vite development server for fictional in-memory fixtures, or `/?local=1` for isolated IndexedDB persistence. Neither needs cloud credentials. The default root is private mode even in development. The build downloads and checksum-verifies a pinned public reference; `ANIME_REFERENCE_FILE` can point to an exact offline copy. See [operations](docs/OPERATIONS.md) and [testing](docs/TESTING.md).

## Security and release

Production is deployed from protected `master`. The required pre-merge check is `quality` under the production-only deployment policy; the legacy `Cloudflare Pages` preview requirement was removed by the owner in December 2026. Keep previews disabled. CI includes credential scans, a moderate+ dependency gate, unit/browser tests, synthetic benchmarks and exact locally built UI verification on PRs. Master pushes retain exact live deployed-asset/security verification. No personal records, secrets or plaintext backups belong in Git or public artefacts. See [security](docs/SECURITY.md), [repository settings](docs/REPOSITORY_SETTINGS.md) and [release evidence](docs/RELEASE_STATUS.md).

For humans and AI agents: read [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md) and [session handover](docs/SESSION_HANDOVER_PROMPT.md) before changes.
