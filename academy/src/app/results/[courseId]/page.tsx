// Plain-language course results (spike 01 finding: never show raw CMI terms).
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

function humanTime(sec: number): string {
  if (sec <= 0) return "not reported";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h && `${h}h`, m && `${m}m`, s && `${s}s`].filter(Boolean).join(" ") || "under a second";
}

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const user = await requireUser();
  if (!user) redirect("/");

  const { courseId } = await params;
  const course = await db.course.findUnique({ where: { id: courseId } });
  if (!course) notFound();

  const attempt = await db.attempt.findUnique({
    where: { userId_courseId: { userId: user.userId, courseId } },
  });

  const finished = attempt?.completionStatus === "completed";
  const quiz =
    attempt?.successStatus === "passed" ? "passed"
    : attempt?.successStatus === "failed" ? "failed"
    : null;
  const scorePct =
    attempt?.scoreScaled != null ? `${Math.round(attempt.scoreScaled * 100)}%` : null;

  const headline = !attempt
    ? "You haven't started this course yet."
    : finished
      ? quiz === "passed"
        ? "🎉 You finished the course and passed the quiz."
        : quiz === "failed"
          ? "You finished the course, but didn't pass the quiz. You can retake it."
          : "You finished the course."
      : "You're partway through this course — your progress is saved.";

  const pill = (text: string, good: boolean | null) => (
    <span
      className={`inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${
        good === true
          ? "bg-[var(--theme-success-background)] text-[var(--theme-success-foreground)]"
          : good === false
            ? "bg-[var(--theme-error-background)] text-[var(--theme-error-foreground)]"
            : "bg-muted text-ink-secondary"
      }`}
    >
      {text}
    </span>
  );

  return (
    <div className="mx-auto max-w-xl">
      <div className="rounded-[16px] border border-line bg-card p-8">
        <h1 className="text-xl font-bold tracking-tight">{course.title}</h1>
        <p className="mt-3 text-lg">{headline}</p>
        {attempt && (
          <dl className="mt-6 space-y-4 text-sm">
            <div>
              <dt className="font-medium text-ink-muted">Course progress</dt>
              <dd className="mt-1">{finished ? pill("Finished", true) : pill("In progress", null)}</dd>
            </div>
            {quiz && (
              <div>
                <dt className="font-medium text-ink-muted">Quiz result</dt>
                <dd className="mt-1">{quiz === "passed" ? pill("Passed", true) : pill("Not passed", false)}</dd>
              </div>
            )}
            {scorePct && (
              <div>
                <dt className="font-medium text-ink-muted">Quiz score</dt>
                <dd className="mt-1 text-base">{scorePct}</dd>
              </div>
            )}
            <div>
              <dt className="font-medium text-ink-muted">Time in course</dt>
              <dd className="mt-1">{humanTime(attempt.totalTimeSec)}</dd>
            </div>
          </dl>
        )}
        <div className="mt-8 flex gap-4 text-sm">
          <Link href={`/player/${course.id}`} className="text-accent hover:underline">
            {finished ? "Review course" : "Continue course"} →
          </Link>
          <Link href="/me" className="text-accent hover:underline">
            My progress →
          </Link>
        </div>
      </div>
    </div>
  );
}
