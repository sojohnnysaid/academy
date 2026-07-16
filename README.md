# Agentic Academy

A lightweight LMS for internal enablement training. Admins upload SCORM 2004
packages, assemble them into learning paths, and govern them through teams,
approvers, statuses, and freshness ratings. Learners sign in with **Agentic
SSO**, take courses in the browser, and automatically earn **holographic
badges and certificates** (Open Badges v2) as they complete courses, hit
milestones, and finish paths. A reports area tracks health at the
individual, course, team, path, and role level.

Built almost entirely on off-the-shelf open-source libraries — the repo only
contains glue and domain logic.

## Architecture

```mermaid
flowchart TB
    subgraph academy["academy/ — Next.js 16 (TypeScript)"]
        direction TB
        learner["Learner UI<br/>/paths · /player/[id] · /results/[id] · /me"]
        admin["Admin Console<br/>courses · paths · teams & governance ·<br/>badge/cert rules · learners · reports"]
        api["API routes<br/>/api/scorm/commit · /api/governance ·<br/>/api/admin/courses · /api/auth/*"]
        player["SCORM player<br/>(scorm-again runtime, SCORM 2004)"]
        engine["Awarding engine<br/>badge & cert rules on completion"]
        gov["Governance<br/>teams → paths → courses<br/>approvers/delegates · status · freshness"]
    end

    agentic["Agentic-hosted sign-in<br/>(OAuth 2.1 + PKCE)"]
    pg[("Postgres<br/>(Prisma)")]
    badging["badging-generation/ :4848<br/>parametric SVG badges/certs<br/>+ Open Badges v2 JSON"]
    agent["Agentic agent / automation<br/>(bearer token)"]

    learner --> player
    player -->|"commit CMI state"| api
    api --> engine
    engine -->|"mint assertion"| badging
    academy -->|Prisma| pg
    learner -.->|"sign in"| agentic
    admin --> gov
    agent -->|"GET/PATCH status & freshness"| api
```

## What's in the box

- **Auth**: OAuth 2.1 authorization-code + PKCE redirect to the Agentic-hosted
  sign-in UI; access-token JWT verified server-side against Agentic's JWKS;
  session in an encrypted cookie (`iron-session`). Users are registered in
  the database on first sign-in as learners; roles are learner → admin →
  super admin. `ADMIN_EMAILS` bootstraps super admins, who manage everyone
  else's role from the admin console (Users & roles).
- **Org hierarchy**: users carry a manager pointer, mirroring Agentic's
  people-data model (`managerEmail`); the reporting tree is derived from it.
  Managers get a **My team** page showing progress for their entire subtree
  (the CEO sees everyone, each level down sees its own branch) and can
  assign/unassign learning paths for their reports. Admins set managers on
  the Users & roles page, or agents push the org chart in bulk via
  `GET/POST /api/org/sync` (bearer `GOVERNANCE_API_TOKEN`) using
  Agentic-indexing-API-shaped payloads:
  `{ "employees": [{ "email": "...", "managerEmail": "..." }] }`. Unknown
  emails are pre-registered and adopted on first sign-in.
- **SCORM**: uploads are unzipped, `imsmanifest.xml` is parsed
  (`fast-xml-parser`), and content is served same-origin. The player mounts
  [scorm-again](https://github.com/jcputney/scorm-again)'s SCORM 2004 API
  (including multi-SCO sequencing); commits persist full CMI state
  (completion, score, suspend data) so progress and resume work like a real
  LMS.
- **Governance**: teams own courses and learning paths. Content and
  badge/cert **approvers** (plus **delegates** who can approve on their
  behalf) are set at the team level and cascade down; paths and courses can
  add/remove inherited approvers or fully override the list. Content carries
  a **status** (draft → in review → approved → deprecated) and a
  **freshness rating** (green/yellow/red, human-set today) surfaced across
  the admin UI and reports. Agents can read and update governance via
  `GET/PATCH /api/governance/...` with a bearer token
  (`GOVERNANCE_API_TOKEN`), e.g. a Agentic agent auditing stale content.
- **Awarding engine**: on every completion, active rules are evaluated —
  badge rules (complete a specific course set, or milestones like "10
  courses completed") and cert rules (complete a learning path). Awards are
  idempotent by DB constraint and mint Open Badges v2 assertions via the
  badging service. Learning-path titles become certificate names.
- **Reports**: tabbed dashboards (Overview / Courses / Learners / Teams /
  Paths / Roles) with radar charts, completion bars, and status/freshness
  donuts. Drill into a course for per-learner checklist and quiz responses,
  or a learner for their skill radar vs the cohort average.
- **Storage**: adapter interface (local disk now, S3-shaped for later).
- **Design**: mirrors the Agentic app design system (theme tokens, DM Sans
  headings, near-black pill CTAs, Agentic link blue).

## Repo layout

| Path | What it is |
|---|---|
| `academy/` | The LMS app (Next.js 16, TypeScript, Tailwind, Prisma) |
| `badging-generation/` | Badge/cert SVG + Open Badges service |
| `spikes/` | Six de-risking experiments with `FINDINGS.md` verdicts — kept for the findings |
| `PLAN.md` | Architecture and milestone plan |
| `docker-compose.yml` | Postgres + badging service |

## Install & run locally

Prereqs: Node 18+, Postgres (local or Docker).

```bash
# 0. Clone
git clone https://github.com/sojohnnysaid/academy.git
cd academy

# 1. Database + badging service
docker compose up -d
#    …or run them yourself: a local Postgres on :5432 and
#    `node badging-generation/server.js` (badging service on :4848)

# 2. The app
cd academy
cp .env.example .env       # set SESSION_SECRET, Agentic client config, and
                           # ADMIN_EMAILS=your email → you become the super admin
npm install
npx prisma db push         # create/update the schema
npm run seed               # optional: demo courses, "Golf Mastery" path, badge/cert rules
npm run dev                # → http://localhost:3000
```

The dev server expects the badging service on `:4848` (`BADGE_SVC`) and
Postgres via `DATABASE_URL`. Sign-in redirects to your Agentic instance; set
`AUTH_MODE=dev` to bypass SSO locally.

Tests: `npm test` (Vitest — manifest parsing, storage adapter) and
`npm run test:e2e` (Playwright smoke test — boots its own dev server on
:3100 with dev auth, signs in, grants and revokes a manual award).

`.env` notes:

- `AGENTIC_BACKEND` / `AGENTIC_CLIENT_ID` — the OAuth client (register the
  redirect URI `<APP_ORIGIN>/auth/callback` with your Agentic instance; dev
  used dynamic client registration, production should use a static client
  from the Agentic admin console).
- `ADMIN_EMAILS` — comma-separated allowlist of **super admins**; re-applied
  on every sign-in. Other admins are promoted in the app (`/admin/users`).
- `AUTH_MODE=dev` — bypass SSO locally (signs in as `DEV_USER_EMAIL`).
- `GOVERNANCE_API_TOKEN` — optional bearer token that lets agents call the
  governance API (`/api/governance`) without a browser session.

Sample SCORM 2004 packages for testing live in `spikes/02-scorm-ingest/samples/`.

## Key libraries

[Next.js](https://nextjs.org) · [Prisma](https://prisma.io) ·
[scorm-again](https://github.com/jcputney/scorm-again) ·
[fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser) ·
[adm-zip](https://github.com/cthackers/adm-zip) ·
[jose](https://github.com/panva/jose) ·
[iron-session](https://github.com/vvo/iron-session) ·
[zod](https://zod.dev) · [Tailwind CSS](https://tailwindcss.com)
