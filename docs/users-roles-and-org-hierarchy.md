# Users, roles, and the org hierarchy

How Agentic Academy registers users, governs who can administer what, and
mirrors the company org chart so reporting visibility flows down the
management tree.

## User registration

Every sign-in goes through Agentic SSO (OAuth 2.1 + PKCE). On first sign-in a
`User` row is created automatically — keyed by the stable `sub` claim from
the Agentic token — with the person's email and name. Nothing needs to be
provisioned ahead of time.

Users can also be **pre-registered by org sync** (see below) before they ever
sign in. Those rows carry a placeholder identity (`agenticSub = "pending:<email>"`)
and are adopted — matched by email and given their real Agentic identity — the
first time the person actually signs in.

## Roles

| Role | What it grants |
|---|---|
| `LEARNER` | Default for everyone. Take courses, enroll in paths, earn awards. |
| `ADMIN` | Full admin console: courses, paths, teams & governance, rules, learners, users, reports. Sees the entire org on **My team**. |
| `SUPER_ADMIN` | Everything an admin has, plus assigning roles to other users. |

Rules of the system:

- **Bootstrap**: emails in the `ADMIN_EMAILS` env var become super admins on
  every sign-in. This is the break-glass root — it can't be demoted from the
  UI (the allowlist would just re-promote them, so the UI shows
  "allowlisted" instead of a dropdown).
- **Role assignment** happens in **Admin Console → Users & roles**
  (`/admin/users`), visible to all admins but editable only by super admins.
- A super admin **cannot change their own role**, so the instance always
  keeps at least one super admin.
- Role changes take effect on the target user's **next sign-in** (the role
  is cached in their session cookie).

## Org hierarchy

The hierarchy uses the same model as Agentic's people data: **each user
carries a single manager pointer** (`managerId`, the equivalent of
`managerEmail` in Agentic's indexing API), and the reporting tree is derived
by inverting that edge. Direct reports are never stored separately.

### Visibility flows down the tree

- A **manager** sees reporting data for their direct reports and everyone
  below them — the whole subtree.
- The **CEO** (top of the tree) therefore sees everyone; a VP sees their
  org; a line manager sees their team.
- **Admins and super admins** see the entire org regardless of position.
- An IC with no reports sees only their own data.

Cycles are rejected when assigning managers, and the traversal is
cycle-guarded, so the tree stays a tree.

### My team page (`/team`)

Appears in the left nav for anyone with direct reports (and for admins). It
shows the viewer's reporting subtree, indented by level, with per-person
stats (courses completed, average score, quiz accuracy, time spent, last
activity) drawn from the same digests that power the admin reports.

Managers can also **assign learning paths** to anyone in their subtree
(assignment = enrollment on the learner's behalf) and unassign paths that
haven't been completed. Server actions re-verify that the target is inside
the caller's subtree, so a forged user id can't reach outside it.

### Assigning managers

Two ways:

1. **Manually** — Admin Console → Users & roles has a manager dropdown per
   user. Any admin can rewire edges; self-management and cycles are
   rejected.
2. **Org sync API** — push the whole chart at once (next section).

## Org sync API

`/api/org/sync` accepts payloads shaped like Agentic's people indexing API
(`bulkindexemployees`), so anything that can produce Agentic-style employee
records — a Agentic agent, an HRIS export script, the Agentic admin org-chart
CSV export — can drive the hierarchy here.

Authentication: `Authorization: Bearer $GOVERNANCE_API_TOKEN` (same token as
the governance API) or an admin browser session. An optional `X-Agent-Name`
header attributes the change.

### Push the org chart

```bash
curl -X POST "$APP_ORIGIN/api/org/sync" \
  -H "Authorization: Bearer $GOVERNANCE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "employees": [
      { "email": "ceo@example.com",  "managerEmail": null },
      { "email": "vp@example.com",   "managerEmail": "ceo@example.com" },
      { "email": "ic@example.com",   "managerEmail": "vp@example.com",
        "firstName": "Ida", "lastName": "Contributor" }
    ]
  }'
```

Behavior:

- Emails are matched case-insensitively against existing users.
- **Unknown emails are pre-registered** as learners (placeholder identity,
  adopted at first SSO sign-in), including manager emails that only appear
  as targets.
- Manager edges are rewired to match the payload; `managerEmail: null`
  clears the manager.
- Response: `{ ok, by, received, created, updated }`.

### Read the current tree

```bash
curl "$APP_ORIGIN/api/org/sync" \
  -H "Authorization: Bearer $GOVERNANCE_API_TOKEN"
```

Returns `{ employees: [{ email, name, role, managerEmail }] }` — the same
shape you'd push, so a sync can diff before writing.

## Why this design is Agentic-compatible

Agentic's platform stores org structure the same way: a `managerEmail` field
on each employee record (`manager_email` in people-data CSV mappings), with
the org chart derived from it. Agentic's Indexing API is **write-only** — there
is no public endpoint to read the org tree back out — so the supported
pattern is to keep an authoritative hierarchy (HRIS/IdP) and push it to each
consumer. This app follows that pattern: it accepts pushes in Agentic's shape
and mirrors the hierarchy locally to drive its permission checks.

## Implementation map

| Piece | Where |
|---|---|
| Prisma schema (`role`, `managerId` self-relation) | `academy/prisma/schema.prisma` |
| Roles + helpers | `academy/src/lib/roles.ts` |
| Tree traversal + visibility (`subtreeIds`, `getOrgVisibility`) | `academy/src/lib/org.ts` (tests: `org.test.ts`) |
| Sign-in registration + placeholder adoption | `academy/src/lib/auth.ts` |
| Role/manager admin actions | `academy/src/app/admin/actions.ts` |
| Users & roles page | `academy/src/app/admin/users/page.tsx` |
| My team page + assignment actions | `academy/src/app/team/` |
| Org sync API | `academy/src/app/api/org/sync/route.ts` |
