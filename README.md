# Taiyou's Anime Library

A standalone React + TypeScript personal anime journal, with franchise-based season and episode tracking. Video storage, acquisition and playback remain out of scope.

## Using the library

Open the [Anime Library](https://taiyous-anime-library.pages.dev/). An existing owner session opens the editorial Home immediately; otherwise the app starts Hugging Face sign-in. Browse featured covers, watching titles, shelf counts and collections, then open All Anime at `/all-anime` for the complete catalogue. Browse posters in batches of 60, switch to List, or open a title directly in its information view. The address retains the selected title through refresh and browser Back/Forward while signed in. Ratings and viewing status are immediately accessible; personal notes and metadata management expand on demand. Changes save automatically to D1 after a short pause. Save library writes immediately. There is no public catalogue or demo in production. Old private links still open the same journal.

Import the personal workbook through Import / restore. Preview every worksheet, resolve conflicting duplicate values and import. Backups retain the journal and its stable identities.

A daily GitHub Actions job fills unique reference matches, missing years and artwork for previously linked TVmaze IDs. It also runs after relevant enrichment-code changes on master. Under the catalogue, open **Enrich library metadata** and select **Enrich remaining library**. Keep the tab open, or pause and resume later. Each outcome is saved. Use the review queue for uncertain titles. Individual records support provider remapping, reference links, studio and related-title discovery and an on-demand episode guide. Source coverage varies.

On the localhost development server only, `/?local=1` uses IndexedDB and `/?demo=1` uses fictional, in-memory test records. The production branch is `master`. Cloudflare deploys merges after the owner-authorised release checks.

Read [private setup](docs/PRIVATE_SETUP.md), [the enrichment decision](docs/adr/010-catalogue-enrichment.md) and [the roadmap](docs/ROADMAP.md).

## Local development

Use Node.js 22+ and run:

~~~sh
npm ci
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run dev
~~~

No private cloud credentials are required for local tests. The pinned dependency lockfile was generated on an actual Node 22 GitHub Actions runner. Tests cover the domain, SQL migration semantics, mocked authentication/storage and browser behaviour; they do not replace live staging tests.

The first build or development-server start downloads a pinned public reference release using curl. For offline builds set ANIME_REFERENCE_FILE to a previously downloaded copy of the exact release JSON. The script verifies its checksum. Private snapshot size is limited to 1.5 MB.

In **Review uncertain matches**, use **Recheck unresolved titles** to apply newly resolvable reference links. The matcher recognises explicit format labels such as `(Movie)`. Spelling suggestions require a manual selection, with format, year, episode count and studio shown where available.

**Cover artwork.** Enrich library metadata shows how many active titles have linked covers. Use **Find missing covers** to revisit titles with an existing provider or anime reference. TVmaze supplies TV artwork when a reliable match exists. Each successful lookup is saved. Use **Filters and sorting → Cover artwork → Missing cover** to browse the remaining titles. Confirming a manual TVmaze match previews its artwork first.

### Bookmarkable navigation
Home (`/`), All Anime (`/all-anime`), Currently Watching (`/currently-watching`), Plan to Watch (`/plan-to-watch`), Completed (`/completed`), On Hold (`/on-hold`), Dropped (`/dropped`), Favourites (`/favourites`) and Archive (`/archived`) have native links. `/genres#genre=Fantasy`, `/collections#collection=…` and `/anime#anime=…&title=…` open the exact private view. Filters, search, sort and grid/list mode use client-only fragments so the CDN never receives personal identifiers or search terms. The title label is cosmetic; stable IDs resolve duplicate/renamed titles. Old `/#anime=…` bookmarks still work. OAuth restores validated destinations from short-lived tab storage.

Catalogue controls: Cloud settings (cloud icon) contains sign-out and manual save; Master controls contains add/import/collection/archive/metadata/backup actions. Scores are display-rounded and absent or failed artwork receives a local title jacket, not a fake provider cover.
