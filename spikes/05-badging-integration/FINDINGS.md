# Spike 05 — Findings: badging service integration

**Verdict: GO.** Verified by a human on 2026-07-13: the LMS can award
credentials programmatically via the badging-generation service and display
them — holographic badge embeds, named certificates, and Open Badges v2 JSON.

## What worked

- **Award flow**: LMS generates a unique `credentialId`
  (`GTA-<ROLE>-<TIER>-<hex>`), calls `GET /api/openbadge` with role/tier/
  recipient/email/credentialId, stores the returned assertion alongside the
  award record. `/embed` iframes render the holographic badge inside the LMS
  page; `/cert.svg` renders certificates with recipient + credentialId.
- **Credential naming** (service updates bbd0911, af6d34d, 10d657b, 2150dd5):
  - `kind=learning-path` → distinct BadgeClass id/name for path certs.
  - `pathName=<title>` → implies learning-path; BadgeClass becomes
    "<pathName> — Learning Path Certificate", slugified into ids; cert
    heading uses the path name. Maps 1:1 to `LearningPath.title`.
  - `title=<name>` → verbatim name override for one-off badges (wins over
    pathName); rendered on the badge art incl. `/embed`.
- Open Badges v2 note: certs and badges are both `BadgeClass` + `Assertion`
  per spec — badge-vs-certificate is our presentation-layer distinction,
  kept interoperable.

## Gotchas

- Catalog API returns uppercase keys (`ROLES`/`TIERS`), not lowercase.
- `/embed` initially dropped `title` (fixed in 2150dd5); tooltip and page
  `<title>` inside `/embed` still use role.name (cosmetic, open).
- Badging service must be running (`node server.js`, port 4848) — in the
  main build it joins docker-compose.

## Recommendation for the main build

BadgeRule/CertRule rows store role, tier, foil, and optional title/pathName;
the awarding engine calls `/api/openbadge` with a DB-generated credentialId
and stores the assertion JSON on the Award row. Trophy wall uses `/embed`
(badges) and `/cert.svg` (certs). Stamp the production origin via `baseUrl`.
