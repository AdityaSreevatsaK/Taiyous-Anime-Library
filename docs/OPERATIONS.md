# Local Development, CI, Release and Recovery Runbook

## Prerequisites
Node.js 22+, Git, a recent Chromium browser and editor. Supported baseline OS: Windows PowerShell and Linux shell. No cloud or paid API credentials are needed to run the initial scaffold.

## First run
~~~powershell
git clone https://github.com/AdityaSreevatsaK/Taiyous-Anime-Library.git
cd Taiyous-Anime-Library
npm ci
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run dev
~~~
Use the local URL printed by Vite. The catalogue is synthetic only and resets after a refresh. If a step fails, inspect the error and Node version; do not suppress type failures or remove tests to pass CI.

## Dependency lock and deterministic installation
A genuine Node 22 GitHub Actions npm install generated the committed `package-lock.json` (lockfileVersion 3), including Playwright. CI and new checkouts now use `npm ci --no-audit --no-fund`; review integrity and advisories before releases. To intentionally update dependencies, use trusted `npm install`, inspect the lockfile diff and execute all gates.

## Branches and PRs
`master` is the authoritative planned release branch. Use `feature/<topic>` or `fix/<topic>` from latest master. Keep scope narrow. Include problem statement, exact files, threat/sync impact, tests, screenshots if UI changed and rollback. Avoid editing unrelated repositories. Do not force push master.

## CI and deployment
`.github/workflows/ci.yml` runs reproducible npm ci, TypeScript, Vitest, production build and Playwright Chromium keyboard/viewport tests on Ubuntu 24.04. It does **not** connect to Hugging Face or publish a private application. A separate **Cloudflare Pages Git integration** builds and hosts the entirely fictional public UI at https://taiyous-anime-library.pages.dev/ (production branch `master`, `npm run build`, output `dist`). The public deployment may run after every merge independently of the GitHub CI result. See [DEMO_PREVIEW.md](DEMO_PREVIEW.md). A future **private application backend** requires separate approval, authenticated server-side Functions, securely configured secrets, backups and verified media rights.

## Configuration
The only reserved public config is `VITE_HUB_URL`. Vite exposes `VITE_*` values to browsers, so never store OAuth client secrets, private storage tokens or owner passwords there. Keep local secrets in excluded files and Cloudflare server-side secret storage after approval.

## Data and backup
No real catalogue store exists yet. Before adding one: specify schemaVersion, revision checks, backup/restore, offline fallback, cache eviction, storage quotas and import size limits. Test restores using synthetic data and document retention. No destructive bulk migration without owner sign-off.

## Rollback
For code: revert the PR or redeploy the last known good tested commit. For a future dataset migration: stop writes, verify an immutable pre-migration backup, restore in a disposable environment first, and then restore production with explicit owner approval. Never treat 'delete and recreate dataset' as recovery.

## Operational checklist
Check build, mobile accessibility, empty/error/offline states, CSP, provider quota/rate limits, private asset authorisation, logs redaction, cache versions, two-device conflict behaviour and any cost implications. Document actual results before claiming production readiness.

### Background catalogue enrichment

The daily GitHub workflow runs at 02:37 UTC and also supports manual dispatch on master. Configure Actions secrets CF_ACCOUNT_ID, ANIME_D1_ID, ANIME_D1_TOKEN (Cloudflare D1 edit for the intended account), and HF_OWNER_SUBJECT. Pages bindings and secrets are independent of Actions. The job matches unique titles against the pinned local edition, fills missing years, and looks up missing artwork using existing TVmaze IDs. Ambiguous titles and new provider matches stay available for manual review. It skips archived entries, logs counts only, and checks the revision and size before each metadata update. Disable the workflow to stop background updates.

The trusted same-repository PR #14 quality workflow includes a presence-only configuration check. It prints missing secret names or confirms all four are present; it does not read or display secret values and does not contact D1. Presence alone does not establish validity or a successful live run. Configure missing secrets through Settings → Secrets and variables → Actions; never use chat, source code or client configuration for secret values.
