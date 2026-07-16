import { db } from "@/lib/db";
import { createPath, addCourseToPath, removePathItem, deletePath } from "../actions";
import { DeleteButton } from "../delete-button";
import { PathEditButton } from "../path-edit-button";
import { SearchSelect } from "../search-select";
import { GovernanceButton } from "../governance-editor";
import { StatusPill, FreshnessDot } from "../governance-badges";
import { getGovernanceContext, getPathGovernance } from "../governance-data";

const inputCls =
  "rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-sm";
const btnCls =
  "h-[34px] rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover";

export default async function AdminPathsPage() {
  const [paths, courses] = await Promise.all([
    db.learningPath.findMany({
      include: {
        items: { include: { course: true }, orderBy: { order: "asc" } },
        _count: { select: { enrollments: true, certRules: true } },
      },
      orderBy: { title: "asc" },
    }),
    db.course.findMany({ orderBy: { title: "asc" } }),
  ]);
  const { teams, users } = await getGovernanceContext();
  const governance = new Map(
    await Promise.all(
      paths.map(async (p) => [p.id, await getPathGovernance(p.id, p.teamId)] as const),
    ),
  );

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Learning paths</h1>
      <form action={createPath} className="mt-4 flex flex-wrap gap-2">
        <input name="title" placeholder="Path title" required className={inputCls} />
        <input name="description" placeholder="Description (optional)" className={`${inputCls} w-72`} />
        <button className={btnCls}>Create path</button>
      </form>
      <div className="mt-4 space-y-4">
        {paths.map((p) => {
          const gov = governance.get(p.id);
          return (
          <div key={p.id} className="rounded-[16px] border border-line bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium">{p.title}</h3>
                  <StatusPill status={p.status} />
                  <FreshnessDot freshness={p.freshness} note={p.freshnessNote} />
                  {gov?.view.teamName && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-ink-secondary">
                      {gov.view.teamName}
                    </span>
                  )}
                </span>
                {p.description && (
                  <p className="mt-0.5 text-xs text-ink-muted">{p.description}</p>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {gov && (
                  <GovernanceButton
                    entity="path"
                    id={p.id}
                    title={p.title}
                    view={gov.view}
                    teams={teams}
                    users={users}
                    ownRows={gov.ownRows}
                  />
                )}
                <PathEditButton path={{ id: p.id, title: p.title, description: p.description }} />
                <DeleteButton
                  action={deletePath.bind(null, p.id)}
                  entityLabel={`the learning path “${p.title}”`}
                  title="Delete this learning path?"
                  description="This cannot be undone."
                  consequences={[
                    `All enrollments in this path are removed (${p._count.enrollments}).`,
                    p._count.certRules > 0
                      ? `${p._count.certRules} certificate ${p._count.certRules === 1 ? "rule" : "rules"} tied to this path will also be deleted.`
                      : "No certificate rules are tied to this path.",
                    "The courses themselves are not deleted.",
                    "Certificates already awarded are kept.",
                  ]}
                />
              </span>
            </div>
            <ol className="mt-2 space-y-1 text-sm">
              {p.items.map((item, idx) => (
                <li key={item.id} className="flex items-center gap-2">
                  <span className="text-ink-muted">{idx + 1}.</span>
                  {item.course.title}
                  <form action={removePathItem.bind(null, item.id)}>
                    <button className="text-xs text-[var(--theme-error-foreground)] hover:underline">remove</button>
                  </form>
                </li>
              ))}
            </ol>
            <form action={addCourseToPath} className="mt-3 flex gap-2">
              <input type="hidden" name="pathId" value={p.id} />
              <SearchSelect
                name="courseId"
                required
                placeholder="Find a course…"
                options={courses.map((c) => ({
                  id: c.id,
                  label: c.title,
                  hint: ((c.tags as string[]) ?? []).join(", ") || undefined,
                }))}
              />
              <button className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg">
                Add course
              </button>
            </form>
          </div>
          );
        })}
        {paths.length === 0 && <p className="text-sm text-ink-muted">No learning paths yet.</p>}
      </div>
    </div>
  );
}
