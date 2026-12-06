# Private Anime Library setup

The private journal opens directly at `/` and fails closed until all environment bindings exist on the exact authorised HTTPS origin. Existing sessions are reused; a 401 initiates one Hugging Face OAuth attempt, with a manual sign-in fallback. The old `/?private=1` URL remains compatible. Explicit sign-out suppresses automatic login until the owner chooses to sign in again.

## Dedicated infrastructure and identity

The existing production service is configured and deployed. The steps below are for a new or separately approved staging installation, not instructions to recreate the live database.
- Create a dedicated D1 database for Anime Library; bind it as ANIME_DB in the approved Cloudflare Pages environment. Never reuse a Novel/Manga database. Apply migrations 0001, 0002 and 0003 in order to the dedicated database after owner approval.
- Register a confidential Hugging Face OAuth application in https://huggingface.co/settings/connected-applications with exact callback https://taiyous-anime-library.pages.dev/api/auth/callback (or a separately approved staging origin and separate registration). Only openid and profile scopes are required. Do not request repository/dataset access.
- Set ANIME_APP_ORIGIN to the exact authorised HTTPS origin, HF_CLIENT_ID, HF_CLIENT_SECRET (secret), and HF_OWNER_SUBJECT (the immutable sub from a trusted verified owner identity; do not guess from username). Never commit these values or expose VITE variables.
- Restrict configuration to the intended deployment environment; preview hosts must not have production bindings. Use rate limiting on sign-in and callback routes before public activation.

## Security and operational acceptance
State and S256 PKCE, one-time database-backed attempts, exact origin/redirect, provider userinfo, owner subject check, hashed revocable session tokens, Secure HttpOnly cookies, same-origin mutation checks and revision-guarded D1 writes are implemented. Sessions expire after 12 hours; OAuth attempts after 10 minutes. Provider tokens are not persisted. The app uses guarded autosave and explicit manual saves; stale revisions reject rather than overwrite.
 
For a new environment or an acceptance review: use a dedicated staging environment, validate actual D1 migrations/RETURNING behaviour, OAuth token exchange and owner subject, cross-device collisions, logout/replay and CSRF, browser storage isolation, secure headers, rate limits, backup and recovery, Cloudflare quotas, and deployment rollback. Review database restoration with exported JSON and versioned backups. Use synthetic records for staging and CI. Existing production release evidence is in [release status](RELEASE_STATUS.md); actual owner acceptance and recovery drills remain separate.
 
References: https://huggingface.co/docs/hub/en/oauth and https://developers.cloudflare.com/d1/platform/limits/

## Metadata and data limits
The owner-initiated TVmaze lookup requests only the entered show title. TVmaze documents CC BY-SA API reuse with attribution and ShareAlike. The journal retains source IDs and links and fills missing year/genres only. Allowlisted provider-hosted artwork is supported; playback is not. Background enrichment only fills eligible missing metadata under revision guards. Live provider coverage and owner review remain ongoing checks.

The current canonical snapshot limit is 1.5 MB, below D1's documented 2 MB row/string limit. Use JSON backups and a reviewed partitioning migration before a collection exceeds that limit; never silently truncate or discard viewing records. The XLSX parser is bounded to 1.5 MB compressed, 12 MB expanded, 20 worksheets, 1,000 data rows and 40 columns per non-empty sheet. CSV has the same row and column limits.

## Application hardening
Application-side fixed-window D1 rate limits: 12 combined sign-in/callback attempts per 10 minutes per Cloudflare-provided client address; 12 metadata lookups and 30 saves per minute per authenticated owner. Keys are HMAC digests using the existing server secret, not stored raw addresses or usernames. Missing client-address headers share a fallback bucket. These are defence-in-depth, not a substitute for edge-level bot protection or quota monitoring; verify Cloudflare header provenance, concurrent rate enforcement, and D1 migration 0003 in staging. The official Hugging Face OIDC discovery document confirms the configured endpoints, S256 and confidential-client authentication: https://huggingface.co/.well-known/openid-configuration.

If a save conflicts with another device or the session expires, export the unsaved draft before explicitly reloading the current saved version or signing in again. A backup is not automatically merged; never blindly restore a stale complete snapshot over newer viewing history.

## Cloudflare OAuth troubleshooting
Workers does not implement Fetch redirect mode `error`. Provider calls use `manual` and reject every non-success response, so credentials are never forwarded to a redirect destination. A 503 includes a fixed diagnostic stage; no token, code, state, credentials or exception details are returned. Restart sign-in from the private journal after a failed callback; the authorisation code and state are single-use. A 403 owner-only response is distinct from an upstream runtime failure.

## Personal workbook import
The private importer recognises the six named fields across all worksheets, ignores serials and empty title rows, combines case-insensitive NFKC exact title matches and detects explicit bright yellow cell fill (RGB FFFF00 or indexed 13). It keeps original rewatch, ending, opinion and romance source text; the romance tag is optional boolean. Missing status defaults to planned for new entries. Conflicting values require explicit selection, existing nonempty annotations are included in choices, no episode viewing is inferred. The workbook is parsed locally; only the confirmed draft is saved to D1. No personal workbook or titles are committed. Other highlight colours and conditional formatting are not interpreted.

Security incident response: Cloud settings → Sign out all devices revokes current owner sessions (including the current one). If account compromise is suspected, first secure the Hugging Face account, revoke affected tokens and rotate compromised secrets; revoke Anime Library sessions afterwards. Existing D1 data and settings are preserved. See https://developers.cloudflare.com/d1/reference/time-travel/ for provider point-in-time recovery; confirm the actual retention in Cloudflare and export independent private backups. No restore or credential rotation is performed automatically.
