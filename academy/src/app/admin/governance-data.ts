import { db } from "@/lib/db";
import {
  resolveCourseGovernance,
  resolvePathGovernance,
  type GovernanceState,
} from "@/lib/governance";
import type { GovernanceView, OwnApproverRow, TeamOption, UserOption } from "./governance-editor";

// Shared server-side loaders that shape governance data for the client editor.

export async function getGovernanceContext(): Promise<{
  teams: TeamOption[];
  users: UserOption[];
}> {
  const [teams, users] = await Promise.all([
    db.team.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.user.findMany({
      orderBy: { email: "asc" },
      select: { id: true, name: true, email: true },
    }),
  ]);
  return {
    teams,
    users: users.map((u) => ({ id: u.id, label: u.name || u.email, hint: u.email })),
  };
}

function toView(state: GovernanceState, teamId: string | null): GovernanceView {
  return {
    status: state.status,
    freshness: state.freshness,
    freshnessNote: state.freshnessNote,
    freshnessUpdatedAt: state.freshnessUpdatedAt?.toISOString() ?? null,
    freshnessUpdatedBy: state.freshnessUpdatedBy,
    teamId,
    teamName: state.team?.name ?? null,
    contentApproverMode: state.contentApproverMode,
    awardApproverMode: state.awardApproverMode,
    contentApprovers: state.contentApprovers,
    awardApprovers: state.awardApprovers,
  };
}

async function ownRowsFor(scopeType: "PATH" | "COURSE", scopeId: string): Promise<OwnApproverRow[]> {
  const rows = await db.approver.findMany({
    where: { scopeType, scopeId },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  const principalIds = [...new Set(rows.map((r) => r.delegateForUserId).filter(Boolean))] as string[];
  const principals = await db.user.findMany({
    where: { id: { in: principalIds } },
    select: { id: true, name: true, email: true },
  });
  const principalById = new Map(principals.map((p) => [p.id, p.name || p.email]));
  return rows.map((r) => ({
    id: r.id,
    domain: r.domain,
    action: r.action,
    userId: r.userId,
    userLabel: r.user.name || r.user.email,
    delegateForUserId: r.delegateForUserId,
    delegateForLabel: r.delegateForUserId
      ? (principalById.get(r.delegateForUserId) ?? "unknown")
      : null,
  }));
}

export async function getPathGovernance(pathId: string, teamId: string | null) {
  const state = await resolvePathGovernance(pathId);
  if (!state) return null;
  return { view: toView(state, teamId), ownRows: await ownRowsFor("PATH", pathId) };
}

export async function getCourseGovernance(courseId: string, teamId: string | null) {
  const state = await resolveCourseGovernance(courseId);
  if (!state) return null;
  return { view: toView(state, teamId), ownRows: await ownRowsFor("COURSE", courseId) };
}
