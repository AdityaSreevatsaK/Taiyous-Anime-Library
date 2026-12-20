# Visual, Interaction and Accessibility Guidelines

## North star
A polished, warm editorial personal library. Prefer restrained surfaces, strong media cover art, generous spacing and consistent hierarchy over dashboards filled with controls. The current Novel Library is the visual reference: compare actual components, styles and screenshots for common interface elements; do not copy its business logic or full implementation wholesale.

## Starter tokens
The production uses the four approved Charcoal, Plum, Sage and Sepia palettes in `src/themes.css`, with shared semantic colour roles and device-local selection. Cinematic artwork retains its dark editorial contrast island. These are local presentation tokens, not a shared runtime dependency.

## Layout and responsiveness
Build mobile first: 320px, 375px, 390px phones; 768px tablet; 1280/1440/1920 desktop. Maintain touch targets of about 44 CSS pixels where practical. Avoid horizontal scrolling, fixed-width modal overflow, clipped tooltips, cramped shelf layouts and controls stacked beside long titles. Preserve aspect ratios of legitimate covers. Use scrollable dialogs with a visible Close action and escape/focus management.

## Behaviour
A visible control must perform the stated action. Do not render inactive search, settings, import, sync or playback buttons. Empty state must distinguish an empty authenticated catalogue from a disconnected or unconfigured service. Explain ratings 1–10 with the existing novel scale when adopted; don't assume zero means unrated.

## Accessibility
Semantic landmarks, labelled inputs, consistent focus rings, keyboard navigation, reduced-motion support, readable high-contrast text, aria-current for the sole selected navigation item, and meaningful text alternatives for covers. Do not depend on colour alone for connected/disconnected state.

## Domain notes
An anime may have alternate titles, OVAs, specials, separate seasons and numbering conventions. Episode labels are not global identifiers; watched status is per stable episode ID, not a single unreliable last-watched counter.

## Performance
Use responsive images, lazy decoding, bounded preloading and viewport-gated cover loading for continuous lists. Avoid shipping unnecessary media assets in the frontend bundle. Measure improvements instead of guessing. Never introduce client-side code that repeatedly fetches private data on every keystroke or navigation event.

## Editorial catalogue increment (issue #15)
Use the approved Taiyou dark sun mark from the Novel Library as a locally hosted asset; no sibling runtime dependency. Cards use native links and show at most two primary genres. Failed or missing private covers display an explicit fallback instead of unrelated decorative artwork. The detail hero uses the existing navy/amber palette; keep season identity and provider counts explicitly distinguished. The cloud icon reports known session connectivity separately from edit and maintenance status, with accessible text in addition to colour. The subsequent approved four-palette increment supersedes the earlier fixed-palette decision.


The editorial Home contains the cinematic hero; the dedicated catalogue and details use the compact linked wordmark and cloud settings icon. Genre chips browse the complete catalogue by genre. Focus is not forced on initial page load; the skip link is available from the first keyboard Tab and client navigation restores focus. The artwork-led hero retains a dark contrast island while the surrounding shell follows the selected palette.

## Catalogue polish (5 December 2026)
Follow the Novel Library's compact cloud icon and expandable settings rather than a persistent connection pill. Sign out, sign out all devices and manual save reside in Cloud settings; add/import/collections/archive/metadata/export reside in Master controls. Preserve autosave, explicit conflict recovery and keyboard/outside-click dismissal. Put inline genre/sort and extra filters on the left, separated grid/list controls on the right. Status-shelf navigation is not an extra filter. Missing and failed images render deterministic, branded title jackets with an explicit generic-cover label, without inventing provider artwork or mutating metadata. A locally hosted shared Taiyou sun SVG is declared as favicon. Raw provider scores are retained; display only at most one decimal.

### Cloud control parity
Use the fixed 42 × 42px, 12px-radius Novel control, 27px Lucide cloud outline and 6px internal green/red status dot. The control has a stable accessible connected/disconnected label, a viewport-contained settings disclosure and an Escape/outside-click dismissal path. Connectivity represents an already-loaded private session with the browser online and no known sign-in requirement; it is not a successful-write receipt or an active network probe. Pending edits, saves, conflicts, errors and enrichment remain separate and readable in settings. No additional requests or storage changes are introduced. The cloud control uses semantic surface, text, border and accent tokens; the four-palette presentation is implemented; see Unified catalogue and presentation below.

## Editorial anime details
Use an expansive, artwork-backed hero with a distinct cover, title, genre, viewing status and rating controls. Below, a two-column editorial layout presents progress, details and personal management in the sidebar, with synopsis, the series season guide and separate tracked episodes in the main column. On narrow screens the synopsis and season guide come first. Provider counts are never displayed as watched progress. The reviewed source correction for TVmaze 5195 separates original Wagnaria!! (13, 13, 14 including finale) from its 2016 spin-off; the raw provider count is retained. No playback or fabricated episode records are introduced.

## Theme-aware glowing scroll spine
Adapted from [Novel Library PR #157](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/157). The global `src/scroll-spine.css` styles native document and nested scrollbars, including navigation, import previews, notes and future same-document panels. The current four-theme implementation selects a root palette; no media reader is added. Future palettes must override the root `--library-background`, `--library-accent-muted`, `--library-accent` and `--library-accent-glow` tokens so all scroll spines adapt automatically. Keep the 18px main desktop track and 10px internal tracks, rounded static gradient and inset glow, intensified on hover/drag. Firefox uses standard native colours; supporting Chromium/WebKit use the gradient. Narrow screens, coarse pointers and forced colours keep system controls. OS overlay visibility and actual Safari/mobile appearance remain browser-controlled. Do not introduce custom scroll tracking, animations, scroll listeners or changes to native scrolling behaviour.


## Unified catalogue and presentation increment
The four selected palettes (Charcoal, Plum, Sage and Sepia) use semantic root tokens and a device-local theme choice. Artwork-led hero panels retain a deliberately dark contrast island. Native scroll spines follow the root palette. The catalogue grid follows the Novel Library's responsive ceiling: two columns through 700px, three at 701–900px, four at 901–1150px, five at 1151–1450px and six from 1451px, with a centred maximum grid width of 1760px and 2:3 cover proportions. List mode remains one column. Every catalogue shelf and filter displays all matching entries on one continuous page; private tags and filters remain in the URL fragment. Legacy page parameters are ignored. The footer mirrors the Novel Library's centred Hub navigation and creator credit. Analytics and metadata maintenance have dedicated authenticated destinations at /analytics and /maintenance. Personal scores use the descriptive Novel ten-point scale, while community scores retain their independent numerical representation. Personal tag chips support additions, removals, suggestions and catalogue browsing; stable collection memberships and imported values remain unchanged. These changes passed exact-master automated verification; owner acceptance remains separate (see RELEASE_STATUS.md).

Startup follows the Novel Library bootstrap at commit c40263f: full viewport centred four-point diamond, Georgia wordmark and muted status with active root palette tokens. Signed-out and load-error states use the same centred shell with their existing action. No startup banner or cover image request; no artificial delay or auth contract change.

The private header mirrors Novel Library's full-width two-row structure: wordmark and cloud at left, global search / Advanced search / theme at right, shelf tabs and management menus below. The anime-specific Master controls retain add/import actions rather than duplicate them. Advanced search uses a left filter panel and compact result cards with real detail links, the existing viewport-gated covers and theme tokens. Smaller screens wrap the header and stack the filter panel.
