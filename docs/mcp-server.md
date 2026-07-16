# Academy MCP server: connecting Agentic agents

The Academy exposes every admin and governance action as an
[MCP](https://modelcontextprotocol.io) tool, so a Agentic agent (or any MCP
client: Cursor, Claude, etc.) can drive the app conversationally: generate
courses, assemble paths, rate freshness, enroll learners, grant badges, and
pull progress reports. There are 27 tools in total: 7 read-only and 20 that
perform writes.

## Endpoint

| | |
|---|---|
| URL | `<APP_ORIGIN>/api/mcp` |
| Transport | Streamable HTTP (stateless JSON-RPC over POST; no SSE session needed) |
| Auth | `Authorization: Bearer <MCP_API_TOKEN>` (falls back to `GOVERNANCE_API_TOKEN`) |
| Identity | Optional `X-Agent-Name: <name>` header, recorded as `agent:<name>` on freshness updates |

The endpoint is **disabled** until one of the two tokens is set. Generate one
with `openssl rand -hex 32` and set it in the environment.

## Connecting from Agentic

In **Admin console → Platform → MCP servers** (Agent Builder → Tools on older
versions), add a remote MCP server:

- Server URL: `https://<your-academy-host>/api/mcp`
- Auth: header `Authorization`, value `Bearer <MCP_API_TOKEN>`

Then enable the server (or individual tools) for the agent in Agent Builder.
The agent discovers the tool list automatically via `tools/list`.

## Tool surface

Read, 7 tools (safe to call freely):

| Tool | What it returns |
|---|---|
| `list_courses` | Catalog with tags, status/freshness, team, completion rules |
| `list_paths` | Paths with ordered course lists |
| `list_teams` | Teams and the content they own |
| `list_users` | Users with role and manager email |
| `list_award_rules` | Badge rules and certificate rules |
| `get_learner_progress` | One learner's attempts, enrollments, awards (by email) |
| `get_governance` | Status, freshness, effective approvers for a course/path |

Write, 20 tools (modify live training data):

| Tool | Action |
|---|---|
| `generate_course` | Agent-generated SCORM course published to the catalog |
| `update_course` | Tags and completion-threshold rule |
| `delete_course` | Cascade delete (irreversible) |
| `create_path` / `update_path` / `delete_path` | Path lifecycle |
| `add_course_to_path` / `remove_course_from_path` | Path membership |
| `set_content_status` | DRAFT / IN_REVIEW / APPROVED / DEPRECATED |
| `set_freshness` | GREEN / YELLOW / RED + note, stamped with caller identity |
| `create_team` / `delete_team` / `assign_to_team` | Team governance |
| `enroll_learner` / `unenroll_learner` | Path enrollment by email |
| `grant_award` / `revoke_award` | Manual badges & certificates |
| `set_user_role` / `set_user_manager` | Roles and org hierarchy |
| `reevaluate_award_rules` | Re-run all rules for everyone |

The registry lives in `academy/src/lib/mcp-tools.ts`; each tool has a Zod
schema that is served to clients as JSON Schema, and handlers share the same
library code as the admin UI (e.g. cascade deletes in
`src/lib/content-ops.ts`), so agent actions and human actions behave
identically.

## Smoke test with curl

```bash
BASE=http://localhost:3000/api/mcp
TOKEN=$MCP_API_TOKEN   # placeholder: export MCP_API_TOKEN from your environment first

# discover tools
curl -s $BASE -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq '.result.tools[].name'

# call one
curl -s $BASE -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_courses","arguments":{}}}' | jq
```

## Security notes

- The token grants **full admin control**; treat it like an admin password
  (Secret Manager in GCP, never in agent prompts).
- Every tool call is server-validated against its schema; malformed arguments
  return a tool error rather than partial writes.
- `delete_course` / `delete_path` are irreversible; consider leaving them
  disabled in the Agentic tool picker for agents that don't need them.
- The existing REST governance API (`/api/governance/...`) and org sync
  (`/api/org/sync`) remain available and unchanged.
