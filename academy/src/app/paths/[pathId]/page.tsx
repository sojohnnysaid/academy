import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export default async function PathDetailPage({
  params,
}: {
  params: Promise<{ pathId: string }>;
}) {
  const user = await requireUser();
  if (!user) redirect("/");

  const { pathId } = await params;
  const path = await db.learningPath.findUnique({
    where: { id: pathId },
    include: {
      items: { include: { course: true }, orderBy: { order: "asc" } },
      enrollments: { where: { userId: user.userId } },
    },
  });
  if (!path) notFound();

  const attempts = await db.attempt.findMany({
    where: { userId: user.userId, courseId: { in: path.items.map((i) => i.courseId) } },
  });
  const byCourse = new Map(attempts.map((a) => [a.courseId, a]));
  const enrolled = path.enrollments.length > 0;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight">{path.title}</h1>
      {path.description && <p className="mt-2 text-ink-secondary">{path.description}</p>}
      {!enrolled && (
        <p className="mt-4 rounded-md bg-muted px-4 py-2 text-sm text-ink-secondary">
          You&apos;re not enrolled in this path yet — enroll from the{" "}
          <Link href="/paths" className="text-accent hover:underline">paths page</Link>.
        </p>
      )}
      <ol className="mt-8 space-y-3">
        {path.items.map((item, idx) => {
          const attempt = byCourse.get(item.courseId);
          const done = attempt?.completionStatus === "completed";
          const started = attempt && !done;
          return (
            <li key={item.id} className="flex items-center gap-4 rounded-[16px] border border-line bg-card p-4">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                  done ? "bg-[var(--theme-success-background)] text-[var(--theme-success-foreground)]" : "bg-muted text-ink-secondary"
                }`}
              >
                {done ? "✓" : idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-medium">{item.course.title}</h3>
                <p className="text-xs text-ink-muted">
                  {done ? "Completed" : started ? "In progress" : "Not started"}
                </p>
              </div>
              {enrolled && (
                <Link
                  href={`/player/${item.courseId}`}
                  className="rounded-full border border-line-strong px-4 py-1.5 text-sm font-medium transition-colors hover:bg-hoverbg"
                >
                  {done ? "Review" : started ? "Continue" : "Start"}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
