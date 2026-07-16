# MCP Review Brief

Pre-read for a short alignment discussion, answering the six requested pre-read items in order. This is the summary; `docs/PROJECT-OVERVIEW.md` is the reference for depth.

## 1. Where the MCP server lives

Repository: `github.com/sojohnnysaid/academy`, branch `main`. The relevant paths, all under `academy/` in the repo:

- `src/app/api/mcp/route.ts`: the endpoint
- `src/lib/mcp-tools.ts`: the tool registry
- `src/lib/content-ops.ts`: shared operations used by both the MCP tools and the admin UI
- `docs/mcp-server.md` (repo root `docs/`): the operator doc

The endpoint URL pattern is `<APP_ORIGIN>/api/mcp`. The protocol is stateless Streamable HTTP carrying JSON-RPC, supporting `initialize`, `tools/list`, `tools/call`, and `ping`. Depth: PROJECT-OVERVIEW.md, "Architecture".

## 2. The 27 tools

| Tool | R/W | Purpose |
|---|---|---|
| **Catalog and progress reads** | | |
| `list_courses` | R | Courses with tags, status, freshness, team, completion rule |
| `list_paths` | R | Learning paths with ordered course lists |
| `list_teams` | R | Teams and the content they own |
| `list_users` | R | Users with role and manager email |
| `list_award_rules` | R | Badge rules and certificate rules |
| `get_learner_progress` | R | One learner's attempts, enrollments, awards |
| `get_governance` | R | Status, freshness, effective approvers for a course or path |
| **Content generation and lifecycle** | | |
| `generate_course` | W | Generate a SCORM course via the Agentic course agent and publish it |
| `update_course` | W | Tags and completion-threshold rule |
| `delete_course` | W | Cascade delete (irreversible) |
| `create_path` | W | New path, optionally with ordered courses |
| `update_path` | W | Rename or edit description |
| `delete_path` | W | Cascade delete (irreversible) |
| `add_course_to_path` | W | Append course to path |
| `remove_course_from_path` | W | Remove course from path |
| **Governance** | | |
| `set_content_status` | W | DRAFT / IN_REVIEW / APPROVED / DEPRECATED |
| `set_freshness` | W | GREEN / YELLOW / RED with note; caller recorded as reviewer |
| `create_team` | W | New governance team |
| `delete_team` | W | Remove team, prune team-scoped approvers |
| `assign_to_team` | W | Attach or detach course/path from a team |
| **Learners, enrollment, awards, users** | | |
| `enroll_learner` | W | Enroll by email in a path |
| `unenroll_learner` | W | Remove an enrollment |
| `grant_award` | W | Manual badge or certificate with optional title and reason |
| `revoke_award` | W | Delete one award by id |
| `set_user_role` | W | LEARNER / ADMIN / SUPER_ADMIN |
| `set_user_manager` | W | Set or clear manager edge; rejects reporting cycles |
| `reevaluate_award_rules` | W | Re-run all badge and certificate rules for every user |

Depth: PROJECT-OVERVIEW.md, "Tool Inventory".

## 3. Functional vs mocked vs proposed, per tool

Status was determined by reading each tool's handler in `src/lib/mcp-tools.ts` and the libraries it calls (`course-agent.ts`, `awards.ts`, `content-ops.ts`). Definitions: **Functional** means real logic against real data end to end. **Functional with mocked dependencies** means the tool's plumbing works but part of what it drives is demo scaffolding. **Proposed** would mean registered without a real implementation.

| Tool | Status | Basis |
|---|---|---|
| `list_courses`, `list_paths`, `list_teams`, `list_users`, `list_award_rules`, `get_learner_progress`, `get_governance` | Functional | Direct Prisma queries returning live database rows; `list_courses` verified by smoke test on July 15, 2026 |
| `generate_course` | Functional with mocked dependencies | The MCP tool, validation, SCORM build, and catalog publish are real, but when `COURSE_AGENT_TOKEN` / `COURSE_AGENT_ID` are unset the course agent emits placeholder content and the response carries `usedMock: true` (`course-agent.ts`). A real Agentic agent run was exercised earlier in development |
| `update_course`, `delete_course`, `create_path`, `update_path`, `delete_path`, `add_course_to_path`, `remove_course_from_path` | Functional | Real database writes; deletes run the same cascade functions as the admin UI (`content-ops.ts`) |
| `set_content_status`, `set_freshness`, `create_team`, `delete_team`, `assign_to_team` | Functional | Real database writes; `set_freshness` verified by smoke test on July 15, 2026 including reviewer attribution |
| `enroll_learner`, `unenroll_learner` | Functional | Real enrollment rows keyed to real users |
| `grant_award` | Functional with mocked dependencies | The award row is real, but the credential assertion is minted by the local badging prototype (`awards.ts` calling the badge service); Open Badges output has no public issuer, so external verification is not real |
| `revoke_award` | Functional | Plain database delete of the award row |
| `set_user_role`, `set_user_manager` | Functional | Real user writes with role validation and org-cycle rejection |
| `reevaluate_award_rules` | Functional with mocked dependencies | Rule evaluation and award minting are real database logic, but minted credentials have the same non-verifiable badging dependency as `grant_award` |

Honest summary: 24 of 27 tools are Functional, 3 are Functional with mocked dependencies (`generate_course`, `grant_award`, `reevaluate_award_rules`), and 0 are proposed-only; no tool is registered without a working implementation. Two caveats apply across the board: the database contains seeded demo content and developer test data (`prisma/seed.ts` loads two sample onboarding courses, one path, one badge rule, one certificate rule), so read results reflect demo state rather than production usage, and if the local badging service is down, awards are still written but without an assertion. Depth: PROJECT-OVERVIEW.md, "What Is Actually Working (Verified)" and "What Is Mocked, Simulated, or Assumed".

## 4. Governance and validation

Every tool has a Zod input schema served to clients as JSON Schema; validation runs before any handler, so malformed arguments return a structured tool error with no partial writes (verified by smoke test on July 15, 2026). Agent calls and admin-UI clicks converge on the same shared operations layer (`src/lib/content-ops.ts`), so both entry points have identical semantics, including cascade deletes. Freshness updates record the caller as `agent:<name>` from the `X-Agent-Name` header, matching the existing REST governance API convention; note that this header is client-asserted and not authenticated. Depth: PROJECT-OVERVIEW.md, "Architecture" and "Security & Governance Model".

## 5. Auth and permissioning

The endpoint requires `Authorization: Bearer <MCP_API_TOKEN>`, falling back to `GOVERNANCE_API_TOKEN`; if neither is set the endpoint is disabled and all requests return 401. Unauthorized requests returning 401 was verified by smoke test on July 15, 2026. The token is effectively an admin credential: it can change roles, delete content, and read learner progress. The current mitigation for destructive access is disabling the `delete_*` tools per agent in Agentic's tool picker, which is client-side scoping, not server enforcement.

Open items, stated plainly:

- No per-tool authorization: any valid token can call all 27 tools.
- No token rotation or expiry: the token is a static environment variable compared by string equality in `src/app/api/mcp/route.ts`.
- A dev-auth bypass exists: `AUTH_MODE=dev` (read into `config.devAuth` in `src/lib/config.ts` and checked in the login route) signs in a fixed local user without contacting Agentic SSO. It is gated only by that environment variable, so deployment configuration must keep it unset outside local development.

Depth: PROJECT-OVERVIEW.md, "Security & Governance Model".

## 6. Where Agentic is used directly

Code paths that call Agentic APIs:

- **OAuth SSO** (`academy/src/app/api/auth/`): sign-in is an OAuth 2.1 authorization-code + PKCE redirect to Agentic, with tokens verified against Agentic's JWKS. Real and exercised throughout development. Production use of the OAuth client would need approval from the instance owner.
- **Agents API** (`src/lib/course-agent.ts`): `generate_course` is the only MCP tool that triggers a Agentic API call; it POSTs to `/rest/api/v1/agents/runs/wait` with a bearer token when agent credentials are configured. The agent used in development was created for this prototype; anything beyond a prototype needs formally provisioned tokens and an owned agent.

Agentic branding in the demo UI: the wordmark style ("agentic academy"), DM Sans headings mirroring the product, badge SVGs reading "AGENTIC ACADEMY", and demo course content containing Agentic logo assets and product-lookalike training screens. All of this is demo-only and has no brand approval; any use beyond a private demo requires brand sign-off.

Intended registration path: in the Agentic admin console, add a remote MCP server with URL `https://<host>/api/mcp` and an `Authorization: Bearer <token>` header, then enable tools per agent in Agent Builder. This has not been performed against a production Agentic instance.

> NEEDS CONFIRMATION: the exact admin-console menu naming for MCP server registration on the current Agentic release ("Platform > MCP servers" vs. Agent Builder > Tools) should be checked against the instance before the discussion.

Depth: PROJECT-OVERVIEW.md, "Where Agentic Is Used Directly".

## Unresolved flags

1. Exact Agentic admin-console menu path for registering a remote MCP server on the current release (section 6).

## Suggested next step

A separate deeper technical session with a live walkthrough of the curl smoke tests is available if useful.
