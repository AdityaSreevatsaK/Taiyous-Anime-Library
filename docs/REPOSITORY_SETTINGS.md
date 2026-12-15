# Repository metadata and owner settings

**Verified 6 December 2026:** public repository, default branch `master`, About description/homepage/topics currently unset at audit start. Public source does not mean public viewing history.

Recommended About settings (Settings → General or About gear):
- Description: Private anime catalogue, watchlists, season and episode tracking, and personal ratings.
- Website: https://taiyous-anime-library.pages.dev/
- Topics: anime, watchlist, typescript, react, personal-library, episode-tracker, cloudflare-pages

The connected GitHub integration cannot edit these settings directly. Do not change visibility without owner approval.

## Production branch protection

Owner created the protection rule. On 15 December 2026 the GitHub branch API still confirmed `master` protected, `quality` (GitHub Actions) and `Cloudflare Pages` required, enforcement everyone. Under the owner-approved production-only deployment policy, remove only the obsolete `Cloudflare Pages` pre-merge check from Settings → Branches → master protection rule → required status checks. Keep `quality`, its GitHub Actions source and all remaining protections. The owner completed this change on 15 December 2026, and the branch API confirmed `quality` is the sole required check; do not replace the Cloudflare status with a fabricated successful check. The quality workflow verifies the production build locally on PRs and exact Cloudflare assets/security on master. The full protection endpoint returned HTTP 403. Recommended additional options (not independently verified): require PRs and up-to-date branches, conversation resolution, linear history, no bypass, no force push/deletion; no mandatory second reviewer for sole maintainer. Do not require `enrich` because it does not run for every PR. Never disable protections to get a release through.

## Remaining owner-only controls

Enable/verify MFA, secret scanning/push protection, Dependabot alerts, least-privilege collaborators/apps and Cloudflare D1 token scope, isolate preview bindings, confirm Time Travel retention and independent private backups. Edge rate limiting and Cloudflare Access need a tested rollout, including OAuth and CI compatibility. No administrative credentials in CI; no self-escalating workflow. See [security](SECURITY.md).
