import { db } from "@/lib/db";

// Governance model
// ----------------
// Teams own courses and learning paths. Approvers (and their delegates) are
// stored as `Approver` rows scoped to a TEAM, PATH, or COURSE, split into two
// domains: CONTENT (approving the course/path itself) and AWARD (approving
// badge/cert issuance). Resolution cascades down the hierarchy:
//
//   team  →  path  →  course
//
// Each lower scope either INHERITs (its ADD rows extend and its REMOVE rows
// subtract from the inherited set) or OVERRIDEs (only its own ADD rows apply,
// discarding everything inherited). Delegates ride along with their
// principal: a delegate is effective only while the person they delegate for
// is an effective approver.

export const CONTENT_STATUSES = ["DRAFT", "IN_REVIEW", "APPROVED", "DEPRECATED"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const FRESHNESS_LEVELS = ["GREEN", "YELLOW", "RED"] as const;
export type Freshness = (typeof FRESHNESS_LEVELS)[number];

export type ApproverDomain = "CONTENT" | "AWARD";
export type ApproverMode = "INHERIT" | "OVERRIDE";
export type ScopeType = "TEAM" | "PATH" | "COURSE";

export type ApproverRow = {
  id: string;
  scopeType: string;
  scopeId: string;
  domain: string;
  action: string;
  userId: string;
  delegateForUserId: string | null;
  user: { id: string; name: string | null; email: string };
};

export type EffectiveApprover = {
  userId: string;
  name: string | null;
  email: string;
  // Scope whose row put this person in the effective set.
  source: ScopeType;
  delegates: { userId: string; name: string | null; email: string; source: ScopeType }[];
};

function loadApprovers(scopes: { scopeType: ScopeType; scopeId: string }[]) {
  return db.approver.findMany({
    where: { OR: scopes.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId })) },
    include: { user: { select: { id: true, name: true, email: true } } },
  }) as Promise<ApproverRow[]>;
}

// Folds one scope's rows into the running approver map. Delegates are
// collected separately and attached at the end so a delegate row can appear
// at any scope level for a principal introduced higher up.
function foldScope(
  set: Map<string, EffectiveApprover>,
  rows: ApproverRow[],
  scope: ScopeType,
  mode: ApproverMode,
) {
  if (mode === "OVERRIDE") set.clear();
  for (const r of rows) {
    if (r.delegateForUserId) continue; // handled after principals resolve
    if (r.action === "REMOVE" && mode === "INHERIT") {
      set.delete(r.userId);
    } else if (r.action === "ADD") {
      set.set(r.userId, {
        userId: r.userId,
        name: r.user.name,
        email: r.user.email,
        source: scope,
        delegates: [],
      });
    }
  }
}

function attachDelegates(set: Map<string, EffectiveApprover>, allRows: ApproverRow[]) {
  for (const r of allRows) {
    if (!r.delegateForUserId || r.action !== "ADD") continue;
    const principal = set.get(r.delegateForUserId);
    if (!principal) continue;
    if (principal.delegates.some((d) => d.userId === r.userId)) continue;
    principal.delegates.push({
      userId: r.userId,
      name: r.user.name,
      email: r.user.email,
      source: r.scopeType as ScopeType,
    });
  }
}

export type GovernanceState = {
  status: string;
  freshness: string | null;
  freshnessNote: string | null;
  freshnessUpdatedAt: Date | null;
  freshnessUpdatedBy: string | null;
  team: { id: string; name: string } | null;
  contentApproverMode: ApproverMode;
  awardApproverMode: ApproverMode;
  contentApprovers: EffectiveApprover[];
  awardApprovers: EffectiveApprover[];
};

// Effective approvers for a learning path: team → path.
export async function resolvePathGovernance(pathId: string): Promise<GovernanceState | null> {
  const path = await db.learningPath.findUnique({ where: { id: pathId }, include: { team: true } });
  if (!path) return null;

  const scopes: { scopeType: ScopeType; scopeId: string }[] = [
    { scopeType: "PATH", scopeId: path.id },
  ];
  if (path.teamId) scopes.push({ scopeType: "TEAM", scopeId: path.teamId });
  const rows = await loadApprovers(scopes);

  const build = (domain: ApproverDomain, mode: ApproverMode) => {
    const domainRows = rows.filter((r) => r.domain === domain);
    const set = new Map<string, EffectiveApprover>();
    foldScope(set, domainRows.filter((r) => r.scopeType === "TEAM"), "TEAM", "INHERIT");
    foldScope(set, domainRows.filter((r) => r.scopeType === "PATH"), "PATH", mode);
    attachDelegates(set, domainRows);
    return [...set.values()];
  };

  return {
    status: path.status,
    freshness: path.freshness,
    freshnessNote: path.freshnessNote,
    freshnessUpdatedAt: path.freshnessUpdatedAt,
    freshnessUpdatedBy: path.freshnessUpdatedBy,
    team: path.team ? { id: path.team.id, name: path.team.name } : null,
    contentApproverMode: path.contentApproverMode as ApproverMode,
    awardApproverMode: path.awardApproverMode as ApproverMode,
    contentApprovers: build("CONTENT", path.contentApproverMode as ApproverMode),
    awardApprovers: build("AWARD", path.awardApproverMode as ApproverMode),
  };
}

// Effective approvers for a course: team → (paths containing it) → course.
// A course can sit in several paths; path-level rows from every containing
// path whose team matches contribute to the inherited set.
export async function resolveCourseGovernance(courseId: string): Promise<GovernanceState | null> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    include: { team: true, pathItems: { select: { pathId: true, path: { select: { teamId: true, contentApproverMode: true, awardApproverMode: true } } } } },
  });
  if (!course) return null;

  const pathIds = course.pathItems.map((pi) => pi.pathId);
  const scopes: { scopeType: ScopeType; scopeId: string }[] = [
    { scopeType: "COURSE", scopeId: course.id },
    ...pathIds.map((id) => ({ scopeType: "PATH" as ScopeType, scopeId: id })),
  ];
  if (course.teamId) scopes.push({ scopeType: "TEAM", scopeId: course.teamId });
  const rows = await loadApprovers(scopes);

  const build = (domain: ApproverDomain, mode: ApproverMode) => {
    const domainRows = rows.filter((r) => r.domain === domain);
    const set = new Map<string, EffectiveApprover>();
    foldScope(set, domainRows.filter((r) => r.scopeType === "TEAM"), "TEAM", "INHERIT");
    // If any containing path overrides, its ADD rows replace the team set for
    // its courses; multiple overriding paths union together.
    const modeKey = domain === "CONTENT" ? "contentApproverMode" : "awardApproverMode";
    const overriding = course.pathItems.filter((pi) => pi.path[modeKey] === "OVERRIDE");
    if (overriding.length > 0) set.clear();
    for (const pi of course.pathItems) {
      const pathRows = domainRows.filter((r) => r.scopeType === "PATH" && r.scopeId === pi.pathId);
      foldScope(set, pathRows, "PATH", "INHERIT");
    }
    foldScope(set, domainRows.filter((r) => r.scopeType === "COURSE"), "COURSE", mode);
    attachDelegates(set, domainRows);
    return [...set.values()];
  };

  return {
    status: course.status,
    freshness: course.freshness,
    freshnessNote: course.freshnessNote,
    freshnessUpdatedAt: course.freshnessUpdatedAt,
    freshnessUpdatedBy: course.freshnessUpdatedBy,
    team: course.team ? { id: course.team.id, name: course.team.name } : null,
    contentApproverMode: course.contentApproverMode as ApproverMode,
    awardApproverMode: course.awardApproverMode as ApproverMode,
    contentApprovers: build("CONTENT", course.contentApproverMode as ApproverMode),
    awardApprovers: build("AWARD", course.awardApproverMode as ApproverMode),
  };
}

// True when `userId` may approve in `domain` for the given content, either as
// an effective approver or as a delegate of one.
export function canApprove(
  state: GovernanceState,
  domain: ApproverDomain,
  userId: string,
): boolean {
  const list = domain === "CONTENT" ? state.contentApprovers : state.awardApprovers;
  return list.some((a) => a.userId === userId || a.delegates.some((d) => d.userId === userId));
}
