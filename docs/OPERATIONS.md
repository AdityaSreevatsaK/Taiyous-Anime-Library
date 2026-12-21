# Local Development, CI, Release and Recovery Runbook

## Prerequisites
Node.js 22+, Git, a recent Chromium browser and editor. Supported baseline OS: Windows PowerShell and Linux shell. No cloud or paid API credentials are needed to run the synthetic or local development journal.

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
Use the local URL printed by Vite. The root defaults to private mode. On the localhost development server, `/?demo=1` explicitly opens fictional reset-on-refresh fixtures and `/?local=1` persists an independent IndexedDB journal. If a step fails, inspect the error and Node version; do not suppress type failures or remove tests to pass CI.

## Dependency lock and deterministic installation
A genuine Node 22 GitHub Actions npm install generated the committed `package-lock.json` (lockfileVersion 3), including Playwright. CI and new checkouts now use `npm ci --no-audit --no-fund`; review integrity and advisories before releases. To intentionally update dependencies, use trusted `npm install`, inspect the lockfile diff and execute all gates.

## Branches and PRs
`master` is the authoritative production branch. Use `feature/<topic>` or `fix/<topic>` from latest master. Keep scope narrow. Include problem statement, exact files, threat/sync impact, tests, screenshots if UI changed and rollback. Avoid editing unrelated repositories. Master is protected. The branch API on 20 December confirmed the owner removed the obsolete `Cloudflare Pages` preview requirement; `quality` remains required, enforcement everyone. Use up-to-date PR branches and squash merges, never direct/force pushes or bypasses. See repository settings for unverified individual options.

## CI and deployment
`.github/workflows/ci.yml` runs reachable-history and public-build credential scans, moderate+ dependency audit, reproducible npm ci, TypeScript, Vitest/Node tests, production build, Playwright Chromium and exact deployed-asset checks on Ubuntu 24.04. Tests use fictional records and mocked private transport. The **Cloudflare Pages Git integration** serves only the owner-authenticated private journal at https://taiyous-anime-library.pages.dev/ (production branch `master`, `npm run build`, output `dist`). Server-side Functions enforce Hugging Face owner authentication and D1 revisions. Keep automatic production deployments on master enabled and preview deployments disabled. PR quality uses loopback production-build verification and synthetic visual evidence instead of a Cloudflare preview. Deployment runs independently of GitHub CI; exact deployed assets, response headers and signed-out API rejection are checked after merge. A failed master check is a release incident, not permission to bypass verification. See [PRIVATE_SETUP.md](PRIVATE_SETUP.md).

## Configuration
Do not add public config that contains private values. Vite exposes `VITE_*` values to browsers, so never store OAuth client secrets, private storage tokens or owner passwords there. Keep local secrets in excluded files and Cloudflare server-side secret storage after approval.

## Data and backup
D1 holds the canonical private snapshot with schema version and revision guards. Use Master controls → Export backup and preview imports; test restores with synthetic data. Private offline edits survive only while the tab stays open. The 1.5 MB snapshot cap and revision checks prevent unsafe writes. No destructive bulk migration without owner sign-off.

## Rollback
For code: revert the PR or redeploy the last known good tested commit. For a future dataset migration: stop writes, verify an immutable pre-migration backup, restore in a disposable environment first, and then restore production with explicit owner approval. Never treat 'delete and recreate dataset' as recovery.

## Operational checklist
Check build, mobile accessibility, empty/error/offline states, CSP, provider quota/rate limits, private asset authorisation, logs redaction, cache versions, two-device conflict behaviour and any cost implications. Document actual results before claiming production readiness.

### Background catalogue enrichment

The daily GitHub workflow runs at 02:37 UTC, supports manual dispatch on master, and runs after master changes to enrichment code or its workflow. It fails before writing if the configured owner is missing or the read revision is inconsistent. Configure Actions secrets CF_ACCOUNT_ID, ANIME_D1_ID, ANIME_D1_TOKEN (Cloudflare D1 edit for the intended account), and HF_OWNER_SUBJECT. Pages bindings and secrets are independent of Actions. The job matches unique titles against the pinned local edition, fills missing years, and looks up missing artwork and season summaries using existing TVmaze IDs. It does not create tracked seasons or mark episodes watched. Ambiguous titles and new provider matches stay available for manual review. It skips archived entries, logs counts only, and checks the revision and size before each metadata update. Disable the workflow to stop background updates.

The current quality workflow includes a presence-only configuration check on master pushes, not PRs. It prints missing secret names or confirms all four are present; it does not read or display secret values and does not contact D1. Presence alone does not establish validity or a successful live run. Configure missing secrets through Settings → Secrets and variables → Actions; never use chat, source code or client configuration for secret values.

### Concurrent edits
Normal saves and foreground metadata checkpoints retain their last confirmed baseline and automatically reconcile independent changes after a 409, including changes on different titles or background metadata versus personal progress. At most three retry writes; every write still uses compare-and-swap. Same-record conflicts, invalid combinations and full backup replacements stop safely; export the draft before explicit reload. No schema or security changes.

### Catalogue network budget
The Novel Library-inspired cover admission queue limits native image starts to four, only for visible cards or the selected/featured artwork. Pending offscreen work is removed; failed/stalled loads release slots. Direct detail routes do not load hidden catalogue covers. Home probes three hero candidates at a time, replacing failed candidates from the existing bounded pool. Metadata lookups stay explicit or in scheduled enrichment; no per-title provider lookups on browse. The browser may reuse cached images according to upstream HTTP policy. No CORS/CSP relaxation, image proxy, durable private cache, new storage or change to artwork licence is introduced.

### Troubleshooting and ongoing maintenance
- Opening the library: inspect GET /api/library; 401 triggers one OAuth attempt, 503 means configuration unavailable, and 403 can mean owner/origin rejection. The centred bootstrap has manual sign-in or retry, not a demo fallback. Consult PRIVATE_SETUP.md before changing credentials.
- CI: identify the exact SHA, failed job and step; use logs with redaction, fix root causes and retain regressions. PRs need no Pages preview; on master a hash mismatch or readiness timeout is a production release incident. Review deployed commit and provider status before retrying. Do not claim a rerun of an older commit verifies a newer one.
- Covers: filter DevTools Fetch/XHR to distinguish metadata calls from native images. Confirm viewport admission, no repeated metadata fan-out, browser cache response and initial versus scroll-triggered transfers. Measure authenticated owner behaviour privately.
- Use standing documentation and coordination duties in AGENTS.md. No additional workflow runs, storage or paid infrastructure merely to generate documentation evidence; reuse existing exact-commit CI where valid.

## Actions housekeeping and storage control
Quality and scheduled enrichment are the only live workflow definitions. Keep both: quality protects master and verifies deployment, enrichment performs revision-guarded background metadata maintenance. PR revisions cancel superseded quality runs; master verifies each exact release independently. Enrichment remains serialized, with cancellation disabled, to protect checkpoint writes. Use npm ci without persistent npm caching (monitor install duration before considering a measured, bounded cache). The pinned reference is checksum-verified and reused within the same benchmark job, not a cross-run artefact. Do not create duplicate triggers or scheduled cleanup runs merely to save storage.

Successful same-repository PR evidence expires after one day; failure diagnostics and master deployment evidence after seven days. The mutually exclusive upload steps execute after checks and use one artefact name, overwrite on rerun, skip cancelled runs and fork PRs. Logs and evidence remain synthetic and redacted. Keep required test steps and exact deployment hashes, regardless of retention. Repository-wide log/artefact retention is a separate setting; verify in Settings → Actions → General, never change account-wide policy on this repo's authority.

### Inventory and cleanup checkpoint (21 December 2026)
At master `3d0c4a082ac039842ee9ed0c5531dc5d7864f666`: 119 visible historical runs across two pages (97 quality, 20 enrichment, one retired temporary Excel resolver and one retired Pages demo). Both active workflows retained. The retired workflow files are already absent; no source workflow removal needed. 12 visible artefacts, 171,908,050 bytes (171.91 MB), all API-reported unexpired at observation. Six successful PR artefacts for merged changes, older than one day, total 103,228,488 bytes, are eligible for early deletion after rechecking exact run status and confirming no outstanding review/audit need. Preserve master evidence and failure diagnostics through their current retention. Retired run IDs 46181338632 (temporary Excel resolver) and 44321261960 (synthetic Pages demo) may be removed after verifying the historical decisions and retaining their source/PR history. Other historical quality/enrichment runs and linked evidence are retained. No deletion was performed by this audit; the available connection lists artefacts but cannot delete Actions runs/artefacts/caches, read caches or repository-wide retention. Existing artefacts retain their original expiry. Do not infer billed storage or cache sizes from artefact bytes.

For an authorised owner shell with GitHub CLI, review live inventory first (no new credentials or workflow permissions):
```sh
repo=AdityaSreevatsaK/Taiyous-Anime-Library
gh api --paginate "repos/$repo/actions/artifacts?per_page=100" --jq '.artifacts[] | [.id,.name,.size_in_bytes,.expired,.expires_at,.workflow_run.id] | @tsv'
gh cache list --repo "$repo" --limit 100
gh api --paginate "repos/$repo/actions/runs?per_page=100" --jq '.workflow_runs[] | [.id,.path,.head_sha,.status,.conclusion] | @tsv'
```
Review exact IDs 17359324764, 17220526926, 17220147047, 17219674985, 16843211939, 16801630209 against current artefacts and successful closed/merged PRs; skip expired or absent entries and any active review. Use `gh api --method DELETE "repos/$repo/actions/artifacts/ID"` for an individually approved eligible ID. For retired runs only, `gh run delete RUN_ID --repo "$repo"` after checking path, completed status and retained evidence. For caches, inspect refs/last access/size and delete confirmed obsolete keys by numeric ID (`gh cache delete ID --repo "$repo"`); never use a blanket delete without review. Re-list after each batch, report successful deletions and byte totals from actual results, and do not count automatic expiry as manual reclamation. No additional paid compute or storage; check actual account billing separately if necessary.
