# Architecture Decision Records

## ADR-001: Independent media repositories
**Status: accepted for scaffolding.** Five repos: Shared Core/hub, existing Novels, Manga, Anime and Movies & TV. Each app owns its data and deployments. The shared hub only provides navigation. This avoids an early shared-backend single point of failure.

## ADR-002: No copied novel storage/auth implementation
**Status: accepted.** The live EPUB app is not a universal media backend. Its private HF data schema and same-origin OAuth session are novel-specific. Evaluate storage options separately and record owner approval.

## ADR-003: Domain-specific progress
**Status: accepted for design, implementation pending.** Watched episode ID set plus explicit series status. Completion must not be inferred solely from most recently watched episode. Cross-media common contracts must not erase these semantics.

## ADR-004: Shared Core adoption is opt-in and versioned
**Status: accepted.** Shared code starts experimental and private; do not install mutable local imports from other repositories or deploy runtime Shared Core dependencies.

## ADR-005: Never fake shipped functionality
**Status: accepted.** Unconfigured storage and playback are visibly labelled planned; demo results are explicitly fictional; CI runs without secrets. Cloudflare's **public synthetic demo** may auto-deploy from `master`, but private storage, media and a tagged release still require separate review.

## Open decisions
- D-01: approved private storage provider, data sizes and cost/retention.
- D-02: per-app auth now versus explicitly designed central SSO later.
- D-03: data schema version, backup/restore and offline cache policy.
- D-04: provider metadata rights, rate limits, attribution and artwork handling.
- D-05: when to consume a pinned Shared Core release.
- D-06: first controlled **private** deployment, environment separation and rollback. The public synthetic UI is already hosted by Cloudflare Pages Git integration.

### ADR template
Create `docs/adr/NNN-title.md` with: Status; Date; Problem; Options and cost; Decision; Rationale; Data/security impact; Compatibility/migration; Rollback; Tests; Owner approval. Never silently re-decide an accepted ADR.

## New proposals (18 November 2026)
- [ADR-006: private storage and authentication options](adr/006-storage-and-auth-options.md), **proposed**, no approved integration.
- [ADR-007: lawful metadata providers, rights and attribution](adr/007-metadata-and-artwork-provider-options.md), **proposed**, no approved integration.
- [RFC-001: potential stateless reusable library UI](RFC_SHARED_UI_001.md), **candidate**, no cross-repo change.

## ADR-003 implementation note
The synthetic branch implements pure episode-set transitions and explicit status commands. This does not constitute approval of a persisted schema or automatic completion inference.

## ADR-008 (29 November 2026)
See [personal tracker foundation](adr/008-personal-tracker-foundation.md): owner-approved product scope, Cloudflare D1 canonical storage direction, Hugging Face OAuth preferred identity, optional TVmaze metadata with attribution, local-first development and private-only cloud access. Selected design is implemented in PR #7 but live services, credentials and release are not yet authorised or verified. Earlier ADRs remain historical where superseded.
