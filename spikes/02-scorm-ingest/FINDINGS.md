# Spike 02 — Findings: SCORM package ingest

**Verdict: GO.** Verified by a human on 2026-07-13: uploaded single-SCO and
multi-SCO SCORM 2004 packages via drag-and-drop, both parsed and launchable;
invalid file rejected with a readable error.

## What worked

- **adm-zip** extract + **fast-xml-parser** on `imsmanifest.xml` reliably
  yields: course title (from the default `<organization>`), schema version
  ("ADL SCORM 2004 3rd Edition"), the item tree (titles, depth,
  `identifierref`), and the launch href by resolving item refs against
  `<resources>`. First launchable item = course launch URL.
- **multer 2.x** for uploads (1.x is blocked by the npm security firewall
  for multiple DoS CVEs — must use ^2.0.0 in the main build).
- Validation: reject if no `imsmanifest.xml` at zip root or no launchable
  resource; surface parse/zip errors as JSON messages.
- Multi-SCO manifests (Sequencing Forced Order, 5 items) parse correctly —
  single-vs-array XML quirks handled with an asArray helper.

## Gotchas

- fast-xml-parser returns an object for one child and an array for many —
  normalize everywhere.
- `adlcp:scormType` attribute casing varies; check both spellings.
- Manifests can technically live in subfolders per spec interpretation;
  spike requires zip-root manifest (fine as a v1 rule, matches common tools).
- For the real app: stream uploads to the Storage adapter rather than
  multer's temp-file default, and cap upload size.

## Recommendation for the main build

Reuse `parseManifest()` largely as-is. Ingest pipeline: upload → store zip →
extract to per-course prefix → parse manifest → create Course row (title,
schema, launchHref, items JSON). Serve extracted content same-origin under
`/packages/:id/…` for the player (spike 01 requirement).
