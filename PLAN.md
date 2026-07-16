# Agentic Technical Academy — Build Plan

A lightweight LMS: admins upload SCORM 2004 packages and assemble them into
learning paths; users sign in via Agentic SSO, take courses, and earn badges and
certificates rendered by the existing `badging-generation/` service.

## Guiding principles

- **Off-the-shelf first.** Use maintained open-source libraries for every hard
  problem (SCORM runtime, auth plumbing, ORM, UI components). We only write
  glue and domain logic.
- **Adapter pattern for storage.** Local disk in v1, but behind a `Storage`
  interface (`put/get/delete/serveUrl`) so swapping in S3/GCS is a new adapter,
  not a rewrite.
- **Badging is a separate service.** The academy calls the existing
  `badging-generation` API (`/badge.svg`, `/cert.svg`, `/api/openbadge`,
  `/embed`) — no badge rendering logic in the LMS.

## Stack

| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js 15 (App Router, TypeScript)** | One deployable for UI + API routes; huge ecosystem |
| DB | **PostgreSQL + Prisma** | Relational fits LMS data; Prisma migrations + typed client |
| SCORM runtime | **[scorm-again](https://github.com/jcputney/scorm-again)** (MIT) | Actively maintained JS SCORM 2004 (and 1.2) API implementation |
| SCORM package parsing | **yauzl/adm-zip** + **fast-xml-parser** for `imsmanifest.xml` | Simple, no native deps |
| Auth | **Agentic Web SDK** sign-in → server-side token verification, session via **iron-session** | Matches Agentic SSO requirement |
| UI | **Tailwind CSS + shadcn/ui** | Fast, modern, accessible components |
| Validation | **zod** | Shared schema validation for API routes |
| Uploads | Next.js route handler + **busboy** streaming to Storage adapter | Handles large SCORM zips |
| Dev/deploy | **docker-compose** (app + postgres + badging service) | Local-first v1 |

## Architecture

```
┌──────────────────────────────┐
│ Next.js app (UI + API)       │
│  /            learner home   │
│  /paths       browse/enroll  │
│  /player/[id] SCORM player   │──── scorm-again runtime, iframe'd content
│  /me          progress/badges│
│  /admin       uploads, paths,│
│               badge rules    │
└──────┬───────────┬───────────┘
       │ Prisma    │ HTTP
┌──────▼─────┐ ┌───▼──────────────┐
│ Postgres   │ │ badging-generation│  :4848 (existing, zero-dep node)
└────────────┘ └──────────────────┘
Storage adapter: LocalDiskStorage (data/packages) → later S3Storage
```

### SCORM flow

1. Admin uploads a SCORM 2004 zip → stored via Storage adapter → unzipped →
   `imsmanifest.xml` parsed → `Course` row created (title, launch URL,
   organization/items).
2. Learner launches a course → player page mounts **scorm-again**'s SCORM 2004
   API (`window.API_1484_11`), loads the content in an iframe served from the
   extracted package.
3. Runtime commits (`cmi.*` data) POST to `/api/scorm/commit` → stored as
   `Attempt` rows (completion status, success status, score, suspend_data,
   total_time). Resume restores suspend_data.

### Auth flow (Agentic SSO)

- Client uses the Agentic Web SDK to sign the user in and obtain a token.
- Token is sent to `/api/auth/session`; server verifies it against the Agentic
  instance, upserts the `User` (email, name), sets an encrypted session cookie.
- Admins: email allowlist in `ADMIN_EMAILS` env / seeded DB table.
- Escape hatch: `AUTH_MODE=dev` bypass for local development.

### Data model (Prisma)

- `User` (agenticId, email, name, isAdmin)
- `Course` (title, version, manifest metadata, storageKey, launchHref)
- `LearningPath` (title, description) / `PathItem` (path, course, order, required)
- `Enrollment` (user, path, enrolledAt, completedAt)
- `Attempt` (user, course, status, score, suspendData, totalTime, raw cmi JSON)
- `BadgeRule` — how badges are awarded, two rule types:
  - `COURSE_SET`: completed all courses in a configured set
  - `MILESTONE`: stat threshold, e.g. `coursesCompleted >= 10`
  - each rule maps to a badging-service `role × tier × foil` config
- `CertRule` — awarded on `LearningPath` completion; maps to cert params
- `Award` (user, ruleId, kind badge|cert, credentialId, awardedAt)

### Awarding engine

On every attempt completion event, an evaluator runs all active rules for that
user; new matches create `Award` rows. Badge/cert imagery is fetched live from
the badging service (`/embed` iframes for the holographic display on `/me`;
`/api/openbadge` JSON downloadable per award).

## Milestones

0. **Spikes** — small end-to-end experiments in `spikes/` (see
   `spikes/README.md`) to de-risk scorm-again playback, manifest parsing,
   Agentic SSO, the storage adapter, badging integration, and the progress
   data model before building for real. Keep findings, discard code.
1. **Scaffold & auth** — Next.js app, Prisma + Postgres via docker-compose,
   Agentic SDK sign-in with dev bypass, admin allowlist, base layout.
2. **SCORM ingest** — admin upload, unzip, manifest parsing, course catalog,
   Storage adapter (local disk).
3. **Player & tracking** — scorm-again player page, commit endpoint, attempt
   persistence, resume, per-course progress UI.
4. **Learning paths & enrollment** — admin path builder (ordered courses),
   learner browse/enroll, path progress computation.
5. **Badges & certs** — BadgeRule/CertRule admin config, awarding engine,
   `/me` trophy wall with holographic embeds, Open Badges JSON export.
6. **Polish & ship** — docker-compose for the full stack (app, db, badging),
   seed script, README, smoke tests (Vitest + Playwright happy path).

## Open items

- Confirm the exact Agentic SDK package/flow for token verification once we wire
  milestone 1 (fallback: dev-mode auth until credentials are available).
  Instance: backend `https://scio-prod-be.agentic.com` (see `spikes/03-agentic-sso/`).
- Badging service currently runs standalone on :4848; we may add a
  `credentialId` passthrough so awards are individually addressable.
