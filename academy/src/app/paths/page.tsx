import { redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { pathProgress } from "@/lib/awards";
import { enroll } from "./actions";

export default async function PathsPage() {
  const user = await requireUser();
  if (!user) redirect("/");

  const paths = await db.learningPath.findMany({
    include: { items: true, enrollments: { where: { userId: user.userId } } },
    orderBy: { title: "asc" },
  });

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Learning paths</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {paths.length === 0 && (
          <p className="text-sm text-ink-muted">
            No learning paths yet. An admin can create them from the Admin page.
          </p>
        )}
        {await Promise.all(
          paths.map(async (p) => {
            const enrolled = p.enrollments.length > 0;
            const prog = enrolled ? await pathProgress(user.userId, p.id) : null;
            return (
              <div key={p.id} className="rounded-[16px] border border-line bg-card p-6">
                <h2 className="font-semibold">{p.title}</h2>
                {p.description && (
                  <p className="mt-1 text-sm text-ink-secondary">{p.description}</p>
                )}
                <p className="mt-2 text-sm text-ink-muted">
                  {p.items.length} course{p.items.length === 1 ? "" : "s"}
                  {prog && ` · ${prog.completed}/${prog.total} completed`}
                  {p.enrollments[0]?.completedAt && " · ✓ path complete"}
                </p>
                <div className="mt-4">
                  {enrolled ? (
                    <Link href={`/paths/${p.id}`} className="text-sm font-medium text-accent hover:underline">
                      Continue →
                    </Link>
                  ) : (
                    <form action={enroll.bind(null, p.id)}>
                      <button className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover">
                        Enroll
                      </button>
                    </form>
                  )}
                </div>
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}
