import { db } from "./db";

// Org hierarchy, modeled after Agentic's people data: each user carries a
// single manager pointer and the reporting tree is derived by inverting the
// edge. Visibility flows down the tree — a manager can see reporting data
// for their direct reports and everyone below them.

export type OrgNode = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  managerId: string | null;
};

export async function loadOrg(): Promise<OrgNode[]> {
  return db.user.findMany({
    select: { id: true, email: true, name: true, role: true, managerId: true },
    orderBy: { email: "asc" },
  });
}

/** ids of everyone strictly below `userId` in the reporting tree. */
export function subtreeIds(users: Pick<OrgNode, "id" | "managerId">[], userId: string): string[] {
  const byManager = new Map<string, string[]>();
  for (const u of users) {
    if (!u.managerId) continue;
    const list = byManager.get(u.managerId) ?? [];
    list.push(u.id);
    byManager.set(u.managerId, list);
  }
  const out: string[] = [];
  const seen = new Set<string>([userId]); // cycle guard
  const queue = [...(byManager.get(userId) ?? [])];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    queue.push(...(byManager.get(id) ?? []));
  }
  return out;
}

/** True if `candidateManagerId` sits at or below `userId` (would create a cycle). */
export function wouldCreateCycle(
  users: Pick<OrgNode, "id" | "managerId">[],
  userId: string,
  candidateManagerId: string,
): boolean {
  if (userId === candidateManagerId) return true;
  return subtreeIds(users, userId).includes(candidateManagerId);
}

export type OrgVisibility = {
  /** ids the viewer may see reporting data for (includes self). */
  visibleIds: Set<string>;
  /** true when the viewer sees the entire org (admins). */
  seesEveryone: boolean;
  directReportIds: string[];
};

/**
 * Reporting visibility for a viewer. Admins and super admins see everyone;
 * otherwise a user sees themself plus their reporting subtree.
 */
export async function getOrgVisibility(viewer: {
  userId: string;
  isAdmin: boolean;
}): Promise<OrgVisibility> {
  const users = await loadOrg();
  const directReportIds = users.filter((u) => u.managerId === viewer.userId).map((u) => u.id);
  if (viewer.isAdmin) {
    return { visibleIds: new Set(users.map((u) => u.id)), seesEveryone: true, directReportIds };
  }
  const visibleIds = new Set([viewer.userId, ...subtreeIds(users, viewer.userId)]);
  return { visibleIds, seesEveryone: false, directReportIds };
}
