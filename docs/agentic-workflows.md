# Agentic Workflows: Agentic SDK + Agentic Technical Academy

*Research write-up — July 2026. Updated after flow #1 ("Generate a SCORM course") shipped.*

This doc summarizes what Agentic's developer platform offers for agentic workflows, how those capabilities map onto the Academy app, and how the first flow — AI-generated SCORM courses — is implemented.

## TL;DR

Agentic's SDK supports agentic integration in **two directions**, and Academy uses both:

1. **Academy → Agentic** *(shipped)*: Academy calls the Agentic Agents API to generate grounded course content, which our SCORM pipeline packages and publishes. Admins can generate a complete course from `/admin/courses` with a topic + audience form.
2. **Agentic → Academy** *(proposed)*: Agentic agents call Academy's REST endpoints as **custom actions** (bearer-token APIs like our existing `/api/governance` and `/api/org/sync` were designed exactly for this).

## What the Agentic SDK offers

| Capability | What it does | Relevance to Academy |
|---|---|---|
| **Agents API** | Run agents built in Agentic's Agent Builder programmatically (`runs/wait` for final response, `runs/stream` for SSE) | Powers course generation (shipped) |
| **Chat API** | Grounded conversational answers over company knowledge | Ad-hoc content generation without a pre-built agent |
| **Search API** | Retrieve source documents | Cite sources inside generated course slides |
| **Custom actions / MCP** | Agentic agents call external APIs (OpenAPI spec or MCP server) | Let Agentic agents create courses/paths *in* Academy |
| **Client SDKs** | Python, TypeScript, Go, Java | We call the REST API directly with `fetch` (no SDK dependency needed) |

Key endpoints (Agents API):

- `POST /rest/api/v1/agents/runs/wait` — execute an agent, block for the final response (what we use)
- `POST /rest/api/v1/agents/runs/stream` — execute with server-sent events (for live progress UIs)
- `GET /rest/api/v1/agents/{agent_id}/schemas` — the agent's input form field names and output schema
- `POST /rest/api/v1/agents/search` — list agents visible to the calling user

Docs: [Agents API overview](https://developers.agentic.com/api/client-api/agents/overview) · [Direct API integration guide](https://developers.agentic.com/guides/agents/direct-api) · [Client API basics](https://developers.agentic.com/api-info/client/getting-started/basic-usage)

## Shipped: "Generate a course with AI"

An admin fills in **topic, audience, and section count** on `/admin/courses`; about a minute later a complete SCORM 2004 package — researched by the Agentic agent, grounded in internal docs, with source citations per section — appears in the course list, ready to assign.

### Pipeline

```
admin form → server action (generateCourse)
  → Agentic agent via POST /rest/api/v1/agents/runs/wait
  → JSON validated + sanitized against CourseSpec schema
  → SCORM builder renders index.html + imsmanifest.xml + shared runtime
  → zip → standard ingest (same path as manual upload) → Course row
```

### Key pieces

| File | Role |
|---|---|
| `academy/src/lib/course-spec.ts` | `CourseSpec` Zod schema — the JSON contract shared with the agent prompt — plus a strict allowlist HTML sanitizer (only `p ul ol li strong em code h3`, all attributes stripped) |
| `academy/src/lib/course-agent.ts` | Calls the agent (`runs/wait`); falls back to a deterministic **mock spec** when the agent isn't configured, so the pipeline works without credentials |
| `academy/src/lib/scorm-template/` | Shared course runtime (`course.js` driven by `window.COURSE_CONFIG`) and stylesheet, extracted from the hand-authored `content-src/` packages |
| `academy/src/lib/scorm-builder.ts` | Renders a validated spec into `index.html` + `imsmanifest.xml` and zips the package |
| `academy/src/lib/course-ingest.ts` | Shared zip → parse → store → DB ingest, used by both manual upload and generation |
| `academy/src/app/admin/course-generator.tsx` | The admin UI panel |
| `academy/scripts/smoke-generated-course.mjs` | Headless-browser smoke test: drives a generated course end to end (nav, checklist, quiz scoring, SCORM completion) |

### Configuration (`academy/.env`)

| Variable | Purpose |
|---|---|
| `COURSE_AGENT_ID` | Agent ID from the Agent Builder URL (`/chat/agents/{id}`) |
| `COURSE_AGENT_TOKEN` | Client API token with the `AGENTS` scope, minted in the admin console (Platform → API tokens → Client tab) of the instance hosting the agent |
| `COURSE_AGENT_BACKEND` | Only if the agent lives on a different Agentic instance than SSO (e.g. agent on support-lab, SSO on prod) |
| `COURSE_AGENT_ACT_AS` | Required for GLOBAL-scoped tokens: the email the agent runs as (sent as `X-Agentic-ActAs`) |

If token or agent ID is missing, generation produces clearly-labeled placeholder courses instead of failing — useful for local dev.

### The agent

"Academy Course Builder" lives in Agent Builder on support-lab. Its prompt instructs it to research internal knowledge and reply with **only** a JSON object matching `CourseSpec`. Its input form fields are `Course Topic`, `Target Audience`, `Number of Sections` — the API requires these exact names in the `input` object (check `GET /agents/{id}/schemas` if the form changes).

### Hard-won integration lessons

- **Token instance matters**: a token only works against the instance that minted it. The secret is shown once, in the creation dialog — the list view only shows the name.
- **GLOBAL-scoped tokens** need an `X-Agentic-ActAs: <email>` header on every call; without it the API returns `400 Required header missing`.
- **Draft agents are invisible to the API** (`403 Not enough user permissions`). The agent must be published and shared with the acting user.
- **Input field names must match the agent's form exactly**, including spaces and capitalization.
- **Latency**: a real run takes ~40–60 s. The server action tolerates this, but the UI sits on "Generating…" — move to `runs/stream` or a background job if it becomes a problem.
- **Trust boundary**: agent output is treated as untrusted. It's schema-validated (Zod) and HTML-sanitized before it touches the build; titles are HTML/XML-escaped in the rendered package.

## Proposed next flows

### 2. "Create a learning path" from Agentic Chat

- Expose a `POST /api/admin/paths` REST endpoint (path CRUD currently lives in server actions only), secured with bearer auth like `/api/governance`.
- Register it as a **custom action** on a Agentic agent via the OpenAPI spec.
- Result: "create an onboarding path for new TSs with these three courses" works directly in Agentic Chat.

### 3. Content freshness / governance loop

A scheduled Agentic agent:

1. Calls `GET /api/governance` for the course inventory.
2. Cross-references course topics against recently updated internal docs via the Search API.
3. Flags stale courses via `PATCH /api/governance/[entity]/[id]`.

Our governance API was shaped for exactly this pattern — this flow needs almost no new Academy code.

## Remaining gaps

- REST endpoints for path/course creation (thin wrappers over existing server-action logic) + OpenAPI spec for custom-action registration (flow #2)
- Freshness-checker agent (flow #3)
- Background-job handling if generation latency becomes a problem
- Decide service account vs. per-admin identity for `COURSE_AGENT_ACT_AS` (currently a personal email; whatever that user can see is what courses get grounded in)
