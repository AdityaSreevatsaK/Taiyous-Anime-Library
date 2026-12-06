# ADR-011: Private editorial navigation and protected releases

**Status:** Implemented; production release evidence 6 December 2026. **Authority:** Owner requests for private-only entry, Novel-inspired UI, navigable URLs, season guides and security hardening.

## Decision

Use one authenticated production journal with an editorial Home, a dedicated full catalogue, fixed shelf paths and client-only fragments for title IDs and filter values. Maintain old bookmarks and bounded OAuth return restoration. Synthetic and local fixtures are restricted to the localhost development server. Keep provider season summaries separate from personal tracking; reviewed corrections do not mutate raw metadata. Use display-only title jackets and rounded community scores.

Keep dedicated D1, existing OAuth scopes, server-side owner checks and revision guards. Harden public request validation before database work, add all-device session revocation, HTTPS/API isolation and pinned CI actions, history/build credential scanning and public-build checks. Protect master with required quality and Cloudflare checks.

## Compatibility, rollback and evidence

No schema migration or new paid service. Roll back through a reviewed PR, checking snapshot decoder compatibility and verifying exact production assets; never weaken branch protection. Refer to [release status](../RELEASE_STATUS.md) for PRs #19–23 and evidence. Remaining operational security measures and actual owner acceptance are tracked separately. No additional authentication gate or automated private backup destination was introduced.
