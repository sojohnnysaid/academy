import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getOrgVisibility, loadOrg, type OrgNode } from "@/lib/org";
import { loadReportData, learnerSlice, fmtDuration } from "@/lib/reporting";
import { assignPathToReport, unassignPathFromReport } from "./actions";

const selectCls =
  "rounded-[12px] border border-line-strong bg-card px-3 py-1.5 pr-8 text-sm";
const btnCls =
  "h-[34px] rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover";

// Reporting-tree view: a manager sees their whole subtree (the CEO sees
// everyone); each level down sees its own subtree, mirroring the Agentic org
// chart. Admins see the full org.
export default async function TeamPage() {
  const viewer = await requireUser();
  if (!viewer) redirect("/");

  const [org, visibility, data] = await Promise.all([
    loadOrg(),
    getOrgVisibility(viewer),
    loadReportData(),
  ]);
  const { visibleIds, seesEveryone } = visibility;

  const canSee = (id: string) => id !== viewer.userId && visibleIds.has(id);
  if (!seesEveryone && ![...visibleIds].some(canSee)) {
    return (
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My team</h1>
        <p className="mt-2 text-sm text-ink-muted">
          You have no direct reports. Ask an admin to assign them on the Users
          page of the admin console.
        </p>
      </div>
    );
  }

  const childrenOf = (id: string) =>
    org.filter((u) => u.managerId === id && visibleIds.has(u.id));
  // Roots of the visible forest: admins start from the org's top level(s),
  // managers from their own direct reports.
  const roots = seesEveryone
    ? org.filter((u) => !u.managerId || !visibleIds.has(u.managerId))
    : childrenOf(viewer.userId);

  const enrollmentsByUser = new Map<string, { pathId: string; completedAt: Date | null }[]>();
  for (const e of data.enrollments) {
    const list = enrollmentsByUser.get(e.userId) ?? [];
    list.push(e);
    enrollmentsByUser.set(e.userId, list);
  }

  function LearnerRow({ user, depth }: { user: OrgNode; depth: number }) {
    const m = learnerSlice(data, user.id);
    const enrolled = enrollmentsByUser.get(user.id) ?? [];
    const enrolledIds = new Set(enrolled.map((e) => e.pathId));
    const assignable = data.paths.filter((p) => !enrolledIds.has(p.id));
    return (
      <>
        <div
          className="rounded-[12px] border border-line bg-card px-4 py-3 text-sm"
          style={{ marginLeft: Math.min(depth, 6) * 20 }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-medium">{user.name ?? user.email}</span>
              <span className="ml-2 text-xs text-ink-muted">
                {m.completedCount}/{m.attempted} courses completed
                {m.avgScore != null && ` · avg score ${m.avgScore}`}
                {m.quizTotal > 0 && ` · quiz ${m.quizCorrect}/${m.quizTotal}`}
                {m.timeSec > 0 && ` · ${fmtDuration(m.timeSec)}`}
                {m.lastActivity &&
                  ` · last active ${new Date(m.lastActivity).toLocaleDateString()}`}
              </span>
            </span>
            <form action={assignPathToReport} className="flex items-center gap-2">
              <input type="hidden" name="userId" value={user.id} />
              <select name="pathId" className={selectCls} required>
                <option value="">Assign a learning path…</option>
                {assignable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <button className={btnCls} disabled={assignable.length === 0}>
                Assign
              </button>
            </form>
          </div>
          {enrolled.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {enrolled.map((e) => {
                const path = data.paths.find((p) => p.id === e.pathId);
                if (!path) return null;
                return (
                  <span
                    key={e.pathId}
                    className="flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs"
                  >
                    {path.title}
                    {e.completedAt ? (
                      <span className="text-ink-muted">✓ completed</span>
                    ) : (
                      <form action={unassignPathFromReport} className="inline">
                        <input type="hidden" name="userId" value={user.id} />
                        <input type="hidden" name="pathId" value={e.pathId} />
                        <button
                          className="text-ink-muted transition-colors hover:text-ink"
                          title="Unassign"
                        >
                          ×
                        </button>
                      </form>
                    )}
                  </span>
                );
              })}
            </div>
          )}
        </div>
        {childrenOf(user.id).map((c) => (
          <LearnerRow key={c.id} user={c} depth={depth + 1} />
        ))}
      </>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">My team</h1>
      <p className="mt-1 text-sm text-ink-muted">
        {seesEveryone
          ? "Admin view: the full org tree."
          : "Everyone in your reporting tree — direct reports and their reports, all the way down."}{" "}
        Assign learning paths and track progress.
      </p>
      <div className="mt-6 grid gap-2">
        {roots
          .filter((u) => u.id !== viewer.userId)
          .map((u) => (
            <LearnerRow key={u.id} user={u} depth={0} />
          ))}
      </div>
    </div>
  );
}
