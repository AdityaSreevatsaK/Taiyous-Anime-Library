# Decision register

Current decisions, with historical rationale retained in ADR files.

| Decision | Current status |
| --- | --- |
| ADR-001 Independent repositories | Accepted and implemented; hub navigation only |
| ADR-002 No copied Novel storage/auth backend | Accepted; separate Anime D1 and OAuth client/session |
| ADR-003 Domain-specific progress | Implemented; explicit stable episode IDs and independent status/season annotations |
| ADR-004 Opt-in versioned Shared Core adoption | Accepted; no runtime package dependency |
| ADR-005 Truthful feature and fixture labels | Implemented; public demo retired, development-only fixtures |
| [ADR-006 Storage/auth alternatives](adr/006-storage-and-auth-options.md) | Historical proposal, selected direction superseded by ADR-008 |
| [ADR-007 Provider alternatives](adr/007-metadata-and-artwork-provider-options.md) | Historical proposal; selected integration in ADR-009/010 |
| [ADR-008 Personal tracker](adr/008-personal-tracker-foundation.md) | Accepted foundation, private D1/OAuth/workbook implemented and deployed |
| [ADR-009 TVmaze enrichment](adr/009-tvmaze-enrichment.md) | Accepted, implemented with later catalogue enrichment refinements |
| [ADR-010 Catalogue enrichment](adr/010-catalogue-enrichment.md) | Implemented; foreground resumable and background revision-guarded missing metadata |
| [ADR-011 Private editorial UI and protected releases](adr/011-private-editorial-and-security.md) | Implemented and verified; account measures remain outstanding |
| Concurrent edits (#25) | Implemented; bounded three-way reconciliation, overlapping conflicts preserve draft |
| Production-only CI (#28) | Accepted; local exact-build PR checks, live master verification, quality remains required |
| Continuous catalogue (#29–30) | Accepted; pagination retired, six-column desktop maximum; Novel parity and local advanced search |
| [RFC-001 Shared UI](RFC_SHARED_UI_001.md) | Candidate only, not adopted |

## Open decisions

- Durable encrypted offline recovery, independent backup destination/retention and larger snapshot partitioning.
- Alternative anime metadata provider, reference release remapping and rights/coverage evaluation.
- Optional edge access protection rollout and CI compatibility.
- Shared Core adoption and central identity only if explicitly approved.
- Media acquisition, storage and playback remain out of scope.

New ADRs must document status/date, problem, options, decision, rationale, privacy/data impact, compatibility/migration, rollback, tests and owner approval. Historical texts describe their original milestone; use current contracts and release evidence for today's state.
