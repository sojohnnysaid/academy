# Project Overview: Agent Infrastructure Prototype (Agentic Academy demo)

Prepared for leadership review. Audience: enablement and product stakeholders. All statements in this document are grounded in the repository as of July 15, 2026; anything mocked, seeded, or assumed is labeled as such.

The target state of this project is agent infrastructure, not an LMS. The core deliverable is a verified MCP (Model Context Protocol) server that exposes 27 typed, schema-validated tools, allowing Agentic agents to execute admin and governance actions (create content, set statuses, rate freshness, enroll learners, grant credentials) through the same code paths a human administrator uses. The web application around it is a demonstration layer: it makes agent actions visible, inspectable, and reversible by a person. The LMS-style elements (SCORM courses, learning paths, badges) are the demo vehicle chosen because enablement content is a familiar, concrete domain, not because an LMS is the product direction.

## Non-Goals

This project does not propose:

- A standalone LMS product.
- A replacement for, or alternative to, the Academy / Enablement Hub roadmap.
- A committed "Agentic Academy" product direction.

It is a working proof of what a Agentic agent can operationally do when given a governed, typed tool surface over real application state.

## What This Is / What This Is Not

**What this is.** An MCP server (`/api/mcp`) with bearer-token auth and 27 tools defined in `academy/src/lib/mcp-tools.ts`, each with a Zod input schema served to clients as JSON Schema. A governance model (content status, freshness ratings with reviewer identity, teams, approvers) that both agents and humans operate on. A shared operations layer (`academy/src/lib/content-ops.ts`) so agent calls and admin-UI clicks have identical semantics. A demo web UI (Next.js 16) where the results of agent actions are visible to people.

**What this is not.** It is not an LMS product plan; the SCORM player, badges, and course catalog exist to give the agent something real to operate on. It is not a SCORM platform strategy. It is not a standalone app roadmap; the app has no independent deployment, user base, or support plan beyond prototype testing.

## Architecture

```mermaid
flowchart LR
    agent["Agentic agent<br/>(or any MCP client)"] -->|"HTTPS POST + Bearer token<br/>JSON-RPC: initialize, tools/list,<br/>tools/call, ping"| mcp["/api/mcp<br/>Streamable HTTP, stateless<br/>(src/app/api/mcp/route.ts)"]
    mcp --> registry["Tool registry<br/>27 tools, Zod schemas served as JSON Schema<br/>(src/lib/mcp-tools.ts)"]
    adminui["Admin UI (Next.js)<br/>server actions<br/>(src/app/admin/actions.ts)"] --> ops
    registry --> ops["Shared operations layer<br/>(src/lib/content-ops.ts, src/lib/awards.ts,<br/>src/lib/course-agent.ts + scorm-builder + course-ingest)"]
    ops --> data[("Postgres via Prisma<br/>+ package files on disk")]
```

The important property: the agent path and the human path converge on the same operations code. A cascade delete issued by an agent through `delete_course` runs the exact function (`deleteCourseCascade`) the admin UI button runs, so there is no divergence in behavior or safety rules between the two entry points.

One representative flow, an agent rating content freshness:

```mermaid
sequenceDiagram
    participant A as Agentic agent
    participant M as /api/mcp
    participant T as Tool registry
    participant DB as Postgres

    A->>M: POST tools/call set_freshness<br/>{entity: "course", id, freshness: "YELLOW", note}<br/>Authorization: Bearer <token><br/>X-Agent-Name: freshness-auditor
    M->>M: verify bearer token
    M->>T: validate args against Zod schema
    T->>DB: update course: freshness, note,<br/>freshnessUpdatedAt = now,<br/>freshnessUpdatedBy = "agent:freshness-auditor"
    DB-->>T: ok
    T-->>M: result
    M-->>A: JSON-RPC result {updated: true}
```

The reviewer identity (`agent:<name>` from the `X-Agent-Name` header) is stored on the record and shown in the admin UI, the same convention the pre-existing REST governance API uses.

## Tool Inventory

All 27 tools, from `academy/src/lib/mcp-tools.ts`. Every tool's input is validated against its Zod schema before any database access; invalid arguments return a tool error and no write occurs.

### Catalog and progress reads

| Tool | R/W | What it does | Validation | Safety notes |
|---|---|---|---|---|
| `list_courses` | R | Courses with tags, status, freshness, team, completion rule | no args | read-only |
| `list_paths` | R | Learning paths with ordered course lists | no args | read-only |
| `list_teams` | R | Teams and the content they own | no args | read-only |
| `list_users` | R | Users with role and manager email | no args | read-only; exposes emails |
| `list_award_rules` | R | Badge rules and certificate rules | no args | read-only |
| `get_learner_progress` | R | One learner's attempts, enrollments, awards | `email` required string | read-only; per-person data |
| `get_governance` | R | Status, freshness, effective approvers for a course or path | `entity` enum, `id` | read-only |

### Content generation and lifecycle

| Tool | R/W | What it does | Validation | Safety notes |
|---|---|---|---|---|
| `generate_course` | W | Runs the Agentic course agent pipeline, builds a SCORM package, publishes it | `topic`, `audience` min length 1; `sections` int 1 to 8 | falls back to a labeled mock if the agent is not configured (`usedMock` in response) |
| `update_course` | W | Tags and completion-threshold rule | tags max 20; percent int 1 to 100 | |
| `delete_course` | W | Cascade delete: attempts, path memberships, package files | `courseId` | irreversible |
| `create_path` | W | New path, optionally with ordered courses | `title` min 1 | |
| `update_path` | W | Rename or edit description | `pathId` | |
| `delete_path` | W | Cascade delete: enrollments, cert rules | `pathId` | irreversible; minted certificates kept |
| `add_course_to_path` | W | Append course to path | ids required | no-op if already present |
| `remove_course_from_path` | W | Remove course from path | ids required | |

### Governance

| Tool | R/W | What it does | Validation | Safety notes |
|---|---|---|---|---|
| `set_content_status` | W | DRAFT / IN_REVIEW / APPROVED / DEPRECATED | status enum | |
| `set_freshness` | W | GREEN / YELLOW / RED plus note | freshness enum, note max 500 | caller identity recorded as reviewer |
| `create_team` | W | New governance team | `name` min 1 | |
| `delete_team` | W | Remove team, prune team-scoped approvers | `teamId` | content survives without a team |
| `assign_to_team` | W | Attach or detach course/path from a team | entity enum; nullable teamId | |

### Learners, enrollment, awards, users

| Tool | R/W | What it does | Validation | Safety notes |
|---|---|---|---|---|
| `enroll_learner` | W | Enroll by email in a path | `email`, `pathId` | no-op if already enrolled |
| `unenroll_learner` | W | Remove an enrollment | `email`, `pathId` | |
| `grant_award` | W | Manual badge or certificate with optional title and reason | kind enum badge/cert; role, tier required | |
| `revoke_award` | W | Delete one award by id | `awardId` | rules may re-mint unless completions also removed (stated in the tool description) |
| `set_user_role` | W | LEARNER / ADMIN / SUPER_ADMIN | role checked against allowed set | grants admin capability; see security section |
| `set_user_manager` | W | Set or clear manager edge | emails resolved to users | rejects reporting cycles |
| `reevaluate_award_rules` | W | Re-run all badge/cert rules for every user | no args | returns counts of newly minted awards |

## What Is Actually Working (Verified)

Each item below was exercised against a live dev server on July 15, 2026, using the curl smoke tests documented in `docs/mcp-server.md`:

- Unauthorized requests are rejected: a `tools/list` POST without the bearer token returned HTTP 401.
- `initialize` returns protocol version `2025-03-26`, server info, and usage instructions.
- `tools/list` returns all 27 tools with JSON Schema inputs (generated from the Zod schemas at request time, not hand-maintained).
- `tools/call` with `list_courses` returned real catalog rows from the running Postgres database (course ids, titles, governance fields).
- Malformed arguments are rejected cleanly: calling `get_learner_progress` with no `email` returned a structured tool error (`isError: true` with the validation message); no partial write occurred because validation runs before any handler code.
- TypeScript compilation (`tsc --noEmit`) and lint checks pass on all files added or changed for the MCP surface.

Also working, independent of MCP, and exercised in the browser during development: Agentic OAuth 2.1 + PKCE sign-in against a real Agentic instance, SCORM 2004 course playback via the `scorm-again` runtime with progress commits to the server, automatic badge/certificate minting on completion, and the reports area. The `generate_course` pipeline has been run end to end against a real Agentic agent ("Academy Course Builder") earlier in development, producing a playable SCORM course; the code path is in `src/lib/course-agent.ts`.

## What Is Mocked, Simulated, or Assumed

This section is deliberately blunt. Items are listed with what they are, why they exist, and what a real implementation would need.

- **Mock course generator.** When `COURSE_AGENT_TOKEN` / `COURSE_AGENT_ID` are not set, `generate_course` produces a deterministic placeholder course (visible in `src/lib/course-agent.ts`: "Placeholder content for a course on X" with a two-question quiz). It exists so the pipeline is testable without Agentic credentials. Responses flag this with `usedMock: true`. Real use requires a published Agentic agent, a user-scoped API token with the `agents` scope, and prompt/output-format maintenance on that agent.
- **Seeded demo content.** `prisma/seed.ts` ingests two internally authored "Day 0 onboarding" sample courses and creates a demo "Day 0 Onboarding" path with a badge rule ("First Steps") and a certificate rule. None of this is production enablement content.
- **Demo course content.** The authored courses in `academy/content-src/` (for example "Agentic Skills: From GitHub to Every Seller", the interactive UI tour) were written by hand or generated for demos. Screens in them that resemble the Agentic product are static recreations for training, not the live product. Content accuracy has not been reviewed by content owners.
- **Dev auth bypass.** `AUTH_MODE=dev` signs in a fixed local user without touching Agentic SSO. It exists for local testing and automated UI checks and must never be set in a shared deployment (called out in `docs/gcp-deployment.md`).
- **Badging service is a local prototype.** The holographic badge/certificate renderer (`badging-generation/`, a plain Node service on port 4848) generates parametric SVGs and Open Badges v2 JSON. The Open Badges assertions are structurally valid but are not backed by a public, stable issuer host, so external verification of a credential is not real yet. Production would need a hosted issuer URL, key management, and a decision on whether Open Badges is even the right credential format.
- **Org hierarchy data.** Manager edges are set by hand in the admin UI or pushed via `/api/org/sync`. There is no live sync from Agentic people data; a real deployment would schedule an agent or job to push the org chart. The API shape was designed to match Agentic indexing API payloads to make that easy, but the sync itself is not built.
- **Reports are computed from demo activity.** The reports area works against whatever is in the database, which as of July 15, 2026 is seed data plus developer test runs. No claims should be made about analytics at scale.
- **Single-instance file storage.** Uploaded SCORM packages are unpacked to local disk (`src/lib/storage.ts`, `LocalDiskStorage`). The interface supports swapping in cloud object storage, but that adapter is not written. Deployment implications are documented in `docs/gcp-deployment.md`.
- **Completion threshold, acknowledgement-style motions.** The per-course completion-percent rule is implemented and enforced server-side at commit time, but has only been exercised with demo courses.

## Where Agentic Is Used Directly

- **Agentic OAuth SSO (real).** Sign-in is an OAuth 2.1 authorization-code + PKCE redirect to the Agentic-hosted sign-in page; tokens are verified against Agentic's JWKS (`academy/src/app/api/auth/`). Used throughout development against a real instance. Registering the OAuth client required admin-console access; production use of that client would need whoever owns the instance to approve it.
- **Agentic Agents API (real, demonstration credentials).** `generate_course` calls `POST /rest/api/v1/agents/runs/wait` with a bearer token, optionally with `X-Agentic-ActAs` for global tokens (`src/lib/course-agent.ts`). The "Academy Course Builder" agent used in development was created in Agent Builder for this prototype. Anything beyond a prototype needs formally provisioned tokens and an owned agent.
- **Agentic branding (demonstration only, needs approval for anything further).** The UI uses the wordmark style ("agentic academy"), DM Sans headings mirroring the product, badge SVGs that say "AGENTIC ACADEMY", and demo course content that includes Agentic logo assets and product-lookalike screens. None of this has brand approval; it exists to make the demo feel real.
- **Intended Agentic MCP registration path.** Admin console, MCP servers section: add a remote server with URL `https://<host>/api/mcp` and an `Authorization: Bearer <token>` header, then enable tools per agent in Agent Builder. This is the documented mechanism (`docs/mcp-server.md`); it has not yet been performed against a production Agentic instance.

> NEEDS CONFIRMATION: the exact admin-console menu naming for MCP server registration on the current Agentic release ("Platform > MCP servers" vs. Agent Builder > Tools) should be checked against the instance before the review.

## Security & Governance Model

- **Auth.** The MCP endpoint requires `Authorization: Bearer <MCP_API_TOKEN>`; it falls back to the pre-existing `GOVERNANCE_API_TOKEN`, and if neither is set the endpoint is disabled (all requests 401). Verified by smoke test.
- **The token is an admin credential.** It can change roles, delete content, and read learner progress. It must be stored like an admin password (Secret Manager in GCP; never pasted into agent prompts).
- **Least privilege at the Agentic layer.** Agentic's tool picker can enable a subset of tools per agent. Recommendation: leave `delete_course`, `delete_path`, `delete_team`, and `set_user_role` disabled for agents that do not need them.
- **Attribution.** Freshness updates record the caller as `agent:<X-Agent-Name>` in `freshnessUpdatedBy`, consistent with the REST governance API convention, so humans can see which agent rated what.
- **Stateless endpoint.** Each request is self-contained JSON-RPC; there is no session to hijack and nothing server-side to leak between calls.
- **Validation before effect.** Zod validation runs before any handler; malformed input cannot cause partial writes.

Open security questions:

- **Single shared bearer token as an admin credential.** One static token (`MCP_API_TOKEN`, falling back to `GOVERNANCE_API_TOKEN`) authorizes every call, and the `X-Agent-Name` header that provides per-agent attribution is client-asserted and unauthenticated, so any token holder can claim any agent name. Production would require authenticated per-agent identity (for example per-agent tokens or signed claims) rather than a shared secret plus a self-declared name.
- **No token rotation or expiry.** The token is a plain environment variable compared with string equality in `src/app/api/mcp/route.ts`; nothing expires or rotates it. Production would require issued credentials with expiry and a rotation procedure that does not interrupt connected agents.
- **No per-tool authorization.** Any valid token can call all 27 tools; the only scoping available is disabling tools (for example `delete_*`) per agent in Agentic's tool picker, which is enforced on the client side, not by this server. Production would require server-side scopes per credential.
- **Dev-auth bypass.** `AUTH_MODE=dev` (read into `config.devAuth` in `src/lib/config.ts` and checked in the login route) signs in a fixed local user without contacting Agentic SSO. It is gated only by that environment variable, with no additional `NODE_ENV` guard, so deployment configuration must guarantee it is unset; production hardening would add a code-level guard refusing dev auth outside local development.
- **Audit logging depth.** Freshness updates persist the actor and timestamp (`freshnessUpdatedBy`, `freshnessUpdatedAt`); all other writes (deletes, role changes, enrollments, awards) persist the result but not who performed the write or when, beyond standard HTTP server logs. Production would require an append-only audit log of tool calls with caller identity and arguments.
- **Local-disk storage of content and artifacts.** Uploaded and generated SCORM packages are unpacked to the local filesystem (`src/lib/storage.ts`), which means artifacts live unencrypted on a single machine and disappear with it. Production would require managed object storage with access controls, encryption at rest, and backups.
- **Rate limiting.** None exists on the endpoint. Production would require request throttling appropriate to an admin-capable API.

## Deployment & Operations

Local run (from the repo):

1. `docker compose up` starts Postgres and the badging service.
2. `cd academy && cp .env.example .env`, fill in values; the relevant additions for MCP are `MCP_API_TOKEN` (generate with `openssl rand -hex 32`).
3. `npx prisma migrate dev`, optionally `npm run seed` for demo content, then `npm run dev`.
4. Verify with the curl smoke tests in the appendix (or `docs/mcp-server.md`).

Registering in Agentic: admin console, add remote MCP server with the public URL of `/api/mcp` plus the bearer header, then enable tools for a specific agent in Agent Builder.

Deployment status, honestly: verified end to end against a live local dev server only (most recently on July 15, 2026). There is no production or shared deployment. A pilot-sized GCP architecture (Cloud Run x2, Cloud SQL, GCS-backed package storage, Secret Manager) is designed and documented in `docs/gcp-deployment.md` but has not been executed. Production readiness would additionally require: a real object-storage adapter, token rotation, audit logging, rate limiting, brand approval for anything user-facing, and load testing beyond a single developer.

## Relationship to the Academy / Enablement Hub Roadmap and the 30-Day MVP

The 30-day MVP, per the 30-day MVP outline shared in internal planning, calls for role-specific launch artifacts generated from structured Launch Enablement Pack data and surfaced in Agentic, with source links, owner and reviewer identity, customer-ready status, known limitations, and acknowledgement. This project is separate work: a demonstration that operational motions of that general kind can be executed by Agentic agents through governed tools. The table below lists, for each MVP need, the related capability that exists in this prototype. It is a statement of what exists, not a proposal that the MVP use it.

| MVP need (per the internal planning outline) | Related capability demonstrated in this prototype | Where |
|---|---|---|
| Role-specific artifacts generated from structured data | Generation from a typed spec (topic, audience, sections) validated before publishing | `generate_course`, `src/lib/course-spec.ts` |
| Source links on generated content | Generated sections carry a `sources` list rendered in the artifact | `course-spec.ts`, SCORM template |
| Owner / reviewer identity | Reviewer identity recorded on freshness updates | `set_freshness`, governance API |
| Customer-ready status | Content status field with values DRAFT, IN_REVIEW, APPROVED, DEPRECATED | `set_content_status` |
| Known limitations / freshness | Freshness rating (GREEN, YELLOW, RED) with a note, timestamp, and recorded reviewer | `set_freshness` |
| Acknowledgement | Checklist interactions recorded per learner; completion thresholds checked server-side | SCORM commit route |
| Unresolved conflicts | No equivalent capability exists in this prototype | none |

Direction and prioritization for the MVP sit with the Enablement roadmap; this section exists only to make potential reuse visible.

## Known Limitations & Open Questions

- Nothing has been tested at scale; all verification is single-developer, single-instance.
- Single static bearer token; no rotation, per-tool scoping, or rate limiting.
- No production deployment exists; the GCP design is on paper.
- Database content is seed and test data; reports reflect that.
- Open Badges credentials are not externally verifiable (no stable public issuer).
- The org chart is manual or API-pushed; no live Agentic people-data sync.
- `generate_course` is synchronous (`runs/wait`); long agent runs could hit client timeouts, and a start/poll pattern would be the fix if that occurs.
- Brand usage is unapproved demo styling.

## Appendix

JSON-RPC methods supported by `/api/mcp`: `initialize`, `ping`, `tools/list`, `tools/call`; `notifications/*` are accepted with an empty 202 per the streamable HTTP transport. All other methods return JSON-RPC error -32601.

Smoke tests (also in `docs/mcp-server.md`, which has the operator-level detail):

```bash
BASE=http://localhost:3000/api/mcp
TOKEN=$MCP_API_TOKEN   # placeholder: export MCP_API_TOKEN from your environment first

# should be 401 without the token
curl -s -o /dev/null -w "%{http_code}\n" $BASE -X POST \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":0,"method":"tools/list"}'

# discover tools
curl -s $BASE -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq '.result.tools[].name'

# read the catalog
curl -s $BASE -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_courses","arguments":{}}}' | jq

# governance write with attribution
curl -s $BASE -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -H 'X-Agent-Name: freshness-auditor' \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"set_freshness","arguments":{"entity":"course","id":"<course-id>","freshness":"YELLOW","note":"screenshots outdated"}}}' | jq
```

### Unresolved flags for human review

1. Exact Agentic admin-console menu path for registering a remote MCP server on the current release.
