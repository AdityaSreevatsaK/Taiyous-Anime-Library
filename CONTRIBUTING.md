# Contributing and AI Agent Collaboration

## Project scope
This repository owns the complete private anime journal, its server API, metadata enrichment and UI. Refer to `AGENTS.md` and the documentation index and relevant current contracts before editing. Other Taiyou repositories have independent owners and release processes.

## Starting a task
1. Follow the mandatory dynamic discovery in AGENTS.md: inspect the local working tree when available, current master, recent commits/diffs, branches, open PRs/issues, CI and deployed evidence; identify concurrent work.
2. Read `README.md`, `AGENTS.md`, architecture, data contracts, security, roadmap and the dedicated session handover.
3. Reproduce the real issue, write precise acceptance criteria, estimate data/privacy/performance effects and identify affected users.
4. Create a short-lived branch from latest master. Keep the diff focused.
5. Implement with unit tests and appropriate browser/integration evidence; update docs as source contracts evolve.
6. Open a PR explaining problem, approach, tests, compatibility, security impact and rollback. Never claim unrun tests passed.
7. Merge only after the exact-head `quality` required check passes and the branch is up to date; squash merge, then verify the exact production deployment. Never bypass branch protection. Record actual merge SHA and deployment separately.

## Local validation
Node 22+, run `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, `npx playwright install --with-deps chromium firefox webkit`, `npm run test:e2e`. The lockfile is committed and CI uses `npm ci` on Ubuntu 24.04. Run all gates before review, including the targeted Firefox and WebKit scroll-spine tests described in `docs/TESTING.md`. CI also scans reachable Git history and dist for secrets, verifies the public build policy and audits moderate+ advisories. See `docs/TESTING.md`.

## Security and data
No private media, real personal records, credentials, OAuth tokens or owner passphrases in Git, log files, PR descriptions, screenshots or client-exposed environment variables. Don't bypass access restrictions. Destructive data operations require explicit owner approval and verified backup/revision protection.

## User experience
Mobile-first responsive layouts; correct keyboard focus, screen reader labels, legible contrast, meaningful empty/offline/error states and no fake functional controls. Preserve existing working application semantics. Benchmark potential bundle/network regressions.

## Cross-repo changes
Propose interfaces to the owning repo instead of editing sibling repos. Shared Core packages are currently experimental and not published. Keep all applications usable if the Personal Hub is offline.

## Reporting
Always distinguish scaffold from implemented product, unverified from tested, committed from merged, merged from deployed, and manual settings from programmatically applied settings. Include exact PR/workflow links and unaddressed issues.

Reconcile affected canonical docs and the Engineering Control Centre project record after material changes as required by AGENTS.md. Report source-only, synthetic, deployed and owner-accepted states separately.
