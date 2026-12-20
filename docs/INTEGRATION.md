# Integration with Taiyou's Shared Core and Other Libraries

## Contract: independence first
Each app must start and display a meaningful empty/error state without Shared Core online. A parent hub navigation link is not an internal service dependency. The parent hub initially lives in `Taiyous-Shared-Core/apps/hub`. Taiyous-Anime-Library remains a distinct deployment with its own permissions and data model.

## Current (implemented) integration
No shared runtime dependency. The deployed journal imports no Shared Core packages, contacts no Novel Library endpoints and uses independent same-origin authentication. The hub can link to the canonical root; it does not proxy private content. Locally hosted shared branding does not imply runtime coupling.

## Planned integration points
1. `@taiyou/contracts`: experimental namespaced media identity and personal rating semantics. Requires version stability, compile-time type checks AND runtime schema validation before use.
2. `@taiyou/ui`: stateless presentation primitives, explicit accessibility and theming contracts. Avoid importing shared business actions or storage code.
3. Hub navigation is already implemented in both directions (Hub destination and Anime footer). Never embed private information in URL query parameters.
4. Optional opt-in cross-media search: future server-side aggregator designed for authorisation, not browser reads against the other private datasets.
5. Optional cross-media collections: separate opt-in feature requiring `{kind, namespace, localId}` references and conflict migration. Existing novel collections must not be rewritten.

## Versioning strategy
Keep package exports small. A shared contract change must be backwards-compatible, unit-tested and reviewed by each consuming app. Start with private npm workspace packages in Shared Core; do not publish a registry package or copy dist artifacts into other repos without owner's approval. When adoption is real, choose a pinned semver release and automated change propagation with rollback. Avoid Git submodules, floating Git URLs, runtime CDN imports and import cycles.

## Authentication and URLs
Cloudflare Pages apps on different origins cannot share same-origin HttpOnly cookies by magic. There is currently **no shared account/identity service**. Design explicit per-app login or deliberate future central identity via an ADR with OAuth redirect origins, scopes, CSRF, logout and session revocation. No prototype that writes auth tokens to localStorage.

## Metadata and file ownership
Persist only lawful catalogue metadata and personal viewing records. Provider IDs, artwork licences and attribution need an explicit source/provenance policy.
A shared hub must never proxy protected media without appropriate server-side permission controls. No streaming or download claims until legally authorised providers, rights and terms are reviewed. Current TVmaze and pinned reference integration is documented in ADR-009/010; new providers require separate approval and rights review.

## Compatibility checklist
Before adopting a Shared Core version: run app tests offline and online, verify exports and CSS isolation, confirm keyboard/mobile accessibility, inspect transitive dependencies and bundle size, verify the hub can be offline, and stage a rollback. Update this file with exact versions and links.
