# Catalogue browsing and resumable enrichment

> Accepted decision with historical foreground details. Current background schedule and scope are in operations; current season guide and UI in design system.


A full-width poster grid is the default. The compact list and detail view share the same entries. Journal changes use debounced revision-guarded saves. Conflicts preserve the draft and expose the existing recovery controls.

The owner initiates a foreground run in the private journal. Each completed item is checkpointed to D1, including uncertain matches. Resume computes the remaining work from saved entries. Pausing can finish an already submitted save. A stale revision stops the run. Never persist private titles or job state to local storage in cloud mode.

The [Anime Offline Database release 2026-27](https://github.com/manami-project/anime-offline-database/releases/tag/2026-27) supplies a frozen multilingual reference. The build verifies the SHA-256 and emits a compressed, same-origin derivative under the upstream [ODbL and DbCL licences](https://github.com/manami-project/anime-offline-database/blob/2026-27/LICENSE). The transformation is in scripts/anime-reference.mjs. Reference IDs are offsets scoped to this exact immutable release. Updating the release requires a new mapping. Artwork from the reference database is excluded. Studios, release year, related works and scores depend on source coverage. Related works are suggestions only.

TVmaze supplies current show information, linked artwork and on-demand episode titles and air dates. Large episode guides stay outside the private snapshot. Animated Japanese-language unique title matches are eligible for automatic linking. Missing or ambiguous matches remain reviewable. The [AniList API terms](https://docs.anilist.co/guide/terms-of-use) restrict competing trackers. We use the published historical reference and TVmaze with attribution. No scraping or new credentials.

Existing backups decode without new fields. Roll forward with the current decoder if reverting the UI after new reference links have been saved. Older strict decoders reject the optional fields. No D1 migration. Tests use synthetic records and mocked services.

Kitsu was also considered. Its public terms endpoint could not be verified during this audit, so this release does not call Kitsu or copy Kitsu artwork.
