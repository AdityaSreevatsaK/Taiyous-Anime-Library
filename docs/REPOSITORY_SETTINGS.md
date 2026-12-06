# Repository Metadata and Owner Settings

**Repository:** https://github.com/AdityaSreevatsaK/Taiyous-Anime-Library  
**Recommended description:** Private anime catalogue, watchlists, season/episode tracking and personal ratings.  
**Visibility:** Public (verified on 18 November 2026; no private user data committed).  
**Default branch:** master.  
**Topics:** anime, watchlist, typescript, react, personal-library, episode-tracker.  
**Homepage URL:** https://taiyous-anime-library.pages.dev/ (confirmed live from owner screenshots).

These metadata values are proposed here because the connected GitHub integration cannot edit repository settings/descriptions directly. The owner can paste them in **GitHub → Repository → Settings → General → Description / Website / Topics**.

Recommended protections: require PR before merging when appropriate; require passing typecheck/test/build once CI is green; disable unreviewed force-push and branch deletion; use least-privilege `GITHUB_TOKEN`; keep secret scanning and dependency alerts enabled. Do not disable protections to mask regressions.

CI uses a generated lockfile with `npm ci` and lockfile-backed caching. **Cloudflare Pages Git integration automatically deploys pushes to `master`**, separately from Actions checks. Require passing CI before merges and do not configure private data or paid API tokens. No tagged production release until owner acceptance.

## Owner settings required for hardened production
The 6 December 2026 audit confirmed `master` unprotected and no rulesets. Connected GitHub integration cannot change these admin settings. In Settings → Branches (or Rules → Rulesets), require pull requests and the `quality` check from GitHub Actions plus Cloudflare Pages where supported, require up-to-date branches, block force pushes/deletions and apply to administrators. For the sole owner, do not require an unavailable second reviewer; if a trusted independent reviewer becomes available, require one. Enable secret scanning/push protection and Dependabot alerts, require MFA on GitHub/Hugging Face/Cloudflare, and remove unused collaborators/apps. In Cloudflare restrict preview bindings, review D1 token permission/resource scope, verify Time Travel retention and configure edge request protection (Access requires tested OAuth and CI integration). Do not change these settings via a self-escalating workflow or give CI administrative credentials.
