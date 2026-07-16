# Executive Summary: Agent Infrastructure Prototype (Agentic Academy demo)

One-page distillation of `docs/PROJECT-OVERVIEW.md`, as of July 15, 2026.

**What this is.** Agent infrastructure: an MCP (Model Context Protocol) server that gives Agentic agents 27 governed, schema-validated tools for admin and governance actions, such as creating content, setting review status, rating freshness, enrolling learners, and granting credentials. Agent calls run through the same shared operations code as the human admin UI, so both entry points have identical behavior and safety rules. 7 of the tools are read-only and 20 perform writes.

**What this is not.** It is not an LMS, a product proposal, or a direction for the Academy / Enablement Hub roadmap. The learning-management elements in the demo (SCORM courses, learning paths, badges) exist only to give the agent something real and inspectable to operate on.

**Current verified status** (curl smoke tests against a live dev server on July 15, 2026):

- The MCP endpoint rejects unauthenticated requests, lists all 27 tools with generated JSON Schemas, and returns real database rows on read calls.
- Malformed tool arguments are rejected by validation before any database write can occur.
- Governance writes record the calling agent's name as the reviewer, visible to humans in the admin UI.

**What is mocked and why.** When Agentic agent credentials are not configured, course generation falls back to a labeled placeholder so the pipeline stays testable, and responses flag this explicitly. The database holds seeded demo content and developer test data, so reports reflect that rather than real usage. Badge credentials are structurally valid Open Badges but have no public issuer, so external verification is not real. Org-chart data is entered manually or pushed via API; there is no live sync from Agentic people data. Uploaded packages live on local disk with no cloud storage adapter written. These are deliberate prototype boundaries, each documented in the full overview with what production would require.

**Where Agentic is used directly, and what would need approval.** Sign-in uses real Agentic OAuth SSO against a live instance; production use of the OAuth client would need approval from the instance owner. Course generation calls the real Agentic Agents API with demonstration credentials created for this prototype; anything further needs formally provisioned tokens and an owned agent. The UI uses Agentic wordmark styling, badge text, and product-lookalike training screens with no brand approval; any use beyond a private demo requires brand sign-off. Registering the MCP server in a production Agentic admin console has not been performed.

**Potential reuse for the 30-day MVP.** The prototype demonstrates capabilities related to needs in the 30-day MVP outline shared in internal planning, including typed generation with source links, reviewer attribution, content status, and freshness ratings. Direction and prioritization for the MVP sit with the Enablement roadmap; this summary only makes the potential reuse visible.
