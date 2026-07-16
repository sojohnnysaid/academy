import { db } from "@/lib/db";
import {
  createTeam,
  deleteTeam,
  assignCourseToTeam,
  assignPathToTeam,
} from "../actions";
import { DeleteButton } from "../delete-button";
import { SearchSelect } from "../search-select";
import { ApproverDomainEditor, type OwnApproverRow } from "../governance-editor";
import { TeamEditButton } from "./team-edit-button";

const inputCls = "rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-sm";
const btnCls =
  "h-[34px] rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover";

export default async function AdminTeamsPage() {
  const [teams, courses, paths, users, approverRows] = await Promise.all([
    db.team.findMany({
      include: {
        courses: { orderBy: { title: "asc" } },
        paths: { orderBy: { title: "asc" } },
      },
      orderBy: { name: "asc" },
    }),
    db.course.findMany({ orderBy: { title: "asc" } }),
    db.learningPath.findMany({ orderBy: { title: "asc" } }),
    db.user.findMany({ orderBy: { email: "asc" }, select: { id: true, name: true, email: true } }),
    db.approver.findMany({
      where: { scopeType: "TEAM" },
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
  ]);

  const userById = new Map(users.map((u) => [u.id, u.name || u.email]));
  const userOptions = users.map((u) => ({ id: u.id, label: u.name || u.email, hint: u.email }));

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Teams</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Teams own courses and learning paths. Approvers and delegates set here cascade to all
        content in the team unless a path or course overrides them.
      </p>

      <form action={createTeam} className="mt-4 flex flex-wrap gap-2">
        <input name="name" placeholder="Team name" required className={inputCls} />
        <input name="description" placeholder="Description (optional)" className={`${inputCls} w-72`} />
        <button className={btnCls}>Create team</button>
      </form>

      <div className="mt-4 space-y-4">
        {teams.map((t) => {
          const ownRows: OwnApproverRow[] = approverRows
            .filter((r) => r.scopeId === t.id)
            .map((r) => ({
              id: r.id,
              domain: r.domain,
              action: r.action,
              userId: r.userId,
              userLabel: r.user.name || r.user.email,
              delegateForUserId: r.delegateForUserId,
              delegateForLabel: r.delegateForUserId
                ? (userById.get(r.delegateForUserId) ?? "unknown")
                : null,
            }));
          const effective = (domain: string) =>
            ownRows
              .filter((r) => r.domain === domain && !r.delegateForUserId && r.action === "ADD")
              .map((r) => ({
                userId: r.userId,
                name: r.userLabel,
                email: "",
                source: "TEAM",
                delegates: ownRows
                  .filter((d) => d.domain === domain && d.delegateForUserId === r.userId)
                  .map((d) => ({ userId: d.userId, name: d.userLabel, email: "", source: "TEAM" })),
              }));

          return (
            <div key={t.id} className="rounded-[16px] border border-line bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <h3 className="font-medium">{t.name}</h3>
                  {t.description && <p className="mt-0.5 text-xs text-ink-muted">{t.description}</p>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <TeamEditButton team={{ id: t.id, name: t.name, description: t.description }} />
                  <DeleteButton
                    action={deleteTeam.bind(null, t.id)}
                    entityLabel={`the team “${t.name}”`}
                    title="Delete this team?"
                    description="This cannot be undone."
                    consequences={[
                      `${t.courses.length} ${t.courses.length === 1 ? "course" : "courses"} and ${t.paths.length} ${t.paths.length === 1 ? "path" : "paths"} become unassigned (they are not deleted).`,
                      "Team-level approvers and delegates are removed; path/course-level entries are kept.",
                    ]}
                  />
                </span>
              </div>

              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <ApproverDomainEditor
                  scopeType="TEAM"
                  scopeId={t.id}
                  domain="CONTENT"
                  domainLabel="Content"
                  users={userOptions}
                  effective={effective("CONTENT")}
                  ownRows={ownRows}
                />
                <ApproverDomainEditor
                  scopeType="TEAM"
                  scopeId={t.id}
                  domain="AWARD"
                  domainLabel="Badge & certificate"
                  users={userOptions}
                  effective={effective("AWARD")}
                  ownRows={ownRows}
                />
              </div>

              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                    Learning paths ({t.paths.length})
                  </p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {t.paths.map((p) => (
                      <li key={p.id} className="flex items-center gap-2">
                        {p.title}
                        <form action={assignPathToTeam}>
                          <input type="hidden" name="pathId" value={p.id} />
                          <input type="hidden" name="teamId" value="" />
                          <button className="text-xs text-[var(--theme-error-foreground)] hover:underline">
                            remove
                          </button>
                        </form>
                      </li>
                    ))}
                    {t.paths.length === 0 && <li className="text-xs text-ink-muted">None yet.</li>}
                  </ul>
                  <form action={assignPathToTeam} className="mt-2 flex gap-2">
                    <input type="hidden" name="teamId" value={t.id} />
                    <SearchSelect
                      name="pathId"
                      required
                      placeholder="Add a learning path…"
                      widthClass="w-56"
                      options={paths
                        .filter((p) => p.teamId !== t.id)
                        .map((p) => ({ id: p.id, label: p.title }))}
                    />
                    <button className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg">
                      Add
                    </button>
                  </form>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                    Courses ({t.courses.length})
                  </p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {t.courses.map((c) => (
                      <li key={c.id} className="flex items-center gap-2">
                        {c.title}
                        <form action={assignCourseToTeam}>
                          <input type="hidden" name="courseId" value={c.id} />
                          <input type="hidden" name="teamId" value="" />
                          <button className="text-xs text-[var(--theme-error-foreground)] hover:underline">
                            remove
                          </button>
                        </form>
                      </li>
                    ))}
                    {t.courses.length === 0 && <li className="text-xs text-ink-muted">None yet.</li>}
                  </ul>
                  <form action={assignCourseToTeam} className="mt-2 flex gap-2">
                    <input type="hidden" name="teamId" value={t.id} />
                    <SearchSelect
                      name="courseId"
                      required
                      placeholder="Add a course…"
                      widthClass="w-56"
                      options={courses
                        .filter((c) => c.teamId !== t.id)
                        .map((c) => ({ id: c.id, label: c.title }))}
                    />
                    <button className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg">
                      Add
                    </button>
                  </form>
                </div>
              </div>
            </div>
          );
        })}
        {teams.length === 0 && <p className="text-sm text-ink-muted">No teams yet.</p>}
      </div>
    </div>
  );
}
