# Verified release status

**Observation date: 6 December 2026.** This is a dated baseline, not a promise that future commits or settings remain unchanged.

- Production: https://taiyous-anime-library.pages.dev/
- Verified production commit: `e0936f00eeef71299fed498c3a1c929981641f2a` ([security PR #23](https://github.com/AdityaSreevatsaK/Taiyous-Anime-Library/pull/23)).
- [PR CI](https://github.com/AdityaSreevatsaK/Taiyous-Anime-Library/actions/runs/47644081549) and [production CI](https://github.com/AdityaSreevatsaK/Taiyous-Anime-Library/actions/runs/47663956816) succeeded: 60 Vitest tests, 42 Chromium tests, Node migration/enrichment tests, zero reported npm vulnerabilities, reachable Git history and public-build credential scans, exact deployment hashes and signed-out API checks, six responsive widths.
- [Background enrichment](https://github.com/AdityaSreevatsaK/Taiyous-Anime-Library/actions/runs/47663956747) succeeded without metadata changes. No personal data or counts are reproduced in this public document.
- Branch API confirms `master` protected, required contexts `quality` and `Cloudflare Pages`, enforcement everyone. Owner confirmed creating protection. Full settings endpoint returned 403; individual rule options are not independently verified.
- No open PRs at audit start. Current branch and CI must be rechecked on each task.

## Product history

PR #19: private-only entry and automatic sign-in. #20: editorial Home, All Anime and bookmarkable views. #21: score rounding, title jackets, compact controls and favicon. #22: editorial detail and distinct series season guide. #23: API hardening, all-session revocation and supply-chain/credential gates.

## Acceptance and outstanding work

- [Issue #15](https://github.com/AdityaSreevatsaK/Taiyous-Anime-Library/issues/15) remains the refinement acceptance register. Owner-authenticated real-device acceptance, manual assistive-technology review and live cross-device conflict/recovery remain distinct from synthetic tests.
- Reconcile historical issues against current implementation before closing.
- Account-only security items: confirm complete branch rule settings, MFA, secret scanning/push protection and dependency alerts, collaborators/app access, Cloudflare token scope, preview isolation, edge request protection and private backup/restore retention/drill.
- No Cloudflare Access rollout or new backup service has been authorised/implemented. Actual owner identity and personal records are not accessed by public CI.
- Documentation changes do not themselves constitute a new verified production release.
