# Taiyou's Anime Library

A standalone React + TypeScript personal anime journal, with franchise-based season and episode tracking. Video storage, acquisition and playback remain out of scope.

## Current implementation

- Add and rename anime, group seasons and films, explicitly track episodes, specials, OVAs and re-releases.
- Personal ratings, independent season ratings/status, notes, tags, collections, archive and restore.
- Search, filters, sorting, favourite views, detailed viewing/runtime counts and nested collection management.
- Edit season/episode metadata, generate missing numbered placeholders without assuming viewing history, and recover unsaved drafts after revision conflicts.
- Excel (.xlsx) and CSV worksheet/column mapping, validated previews and explicit season grouping. JSON backups retain stable identities and annotations.
- Revision-guarded local IndexedDB and authenticated Cloudflare D1 repository adapters.
- Hugging Face OAuth with owner-subject verification, one-time state and PKCE, hashed revocable sessions, same-origin mutation checks and database-backed application rate limiting.
- Optional owner-initiated TVmaze metadata lookup, confirmed matches and attribution. No external artwork is automatically imported.

## Modes and deployment

The public Cloudflare Pages demonstration at https://taiyous-anime-library.pages.dev/ remains synthetic and in memory. The new branch is not a live private service until explicitly deployed and configured.

- Local development: `/?local=1` on localhost opens an empty, isolated IndexedDB journal. Explicit saves persist on that device only.
- Private mode: `/?private=1` requires a fully configured authenticated same-origin API. It fails closed when configuration or authorisation is absent. Never use real viewing history in the public demo.
- Production builds are connected to GitHub master through Cloudflare Pages Git integration. GitHub Actions runs independent quality gates; merges may trigger deployment. Do not merge/deploy without owner approval when production changes are involved.

Read [private setup](docs/PRIVATE_SETUP.md), [data contracts](docs/DATA_CONTRACTS.md), [security](docs/SECURITY.md), [ADR-008](docs/adr/008-personal-tracker-foundation.md) and [testing](docs/TESTING.md).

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

## Release constraints

Dedicated D1 and Hugging Face OAuth configuration, actual integration and recovery verification, rate limiting, accessibility and deployment approval remain outstanding. The personal data snapshot limit is 1.5 MB initially. Broader anime metadata/cover art, advanced collection management and lawful optional viewing links are future refinements. No secrets or private user data in Git, previews, fixtures, logs or VITE variables. Other Taiyou repositories remain independent.
