import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { mergedInteractions, interactionKind, type Interaction, fmtDuration } from "@/lib/reporting";
import { StatCard } from "../../charts";
import { StatusPill, FreshnessDot } from "../../../governance-badges";

function InteractionRows({ interactions }: { interactions: Interaction[] }) {
  if (interactions.length === 0) {
    return <p className="px-4 py-2 text-xs text-ink-muted">No recorded responses yet.</p>;
  }
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-left text-ink-muted">
          <th className="px-4 py-1 font-medium">Kind</th>
          <th className="px-4 py-1 font-medium">Item</th>
          <th className="px-4 py-1 font-medium">Response</th>
          <th className="px-4 py-1 font-medium">Result</th>
        </tr>
      </thead>
      <tbody>
        {interactions.map((i, idx) => (
          <tr key={`${i.id}-${idx}`} className="border-t border-line">
            <td className="px-4 py-1.5 capitalize text-ink-secondary">{interactionKind(i.id ?? "")}</td>
            <td className="px-4 py-1.5">{i.description || i.id}</td>
            <td className="px-4 py-1.5 text-ink-secondary">
              {i.learner_response === "true" ? "confirmed" : (i.learner_response ?? "—")}
            </td>
            <td className="px-4 py-1.5">
              {i.result === "correct" ? (
                <span className="text-[var(--theme-success-foreground)]">✓ {i.result}</span>
              ) : i.result === "incorrect" ? (
                <span className="text-[var(--theme-error-foreground)]">✗ {i.result}</span>
              ) : (
                <span className="text-ink-muted">{i.result ?? "—"}</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function CourseReportDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  const course = await db.course.findUnique({
    where: { id: courseId },
    include: { attempts: { include: { user: true }, orderBy: { updatedAt: "desc" } } },
  });
  if (!course) notFound();

  const attempts = course.attempts;
  const completed = attempts.filter((a) => a.completionStatus === "completed");
  const scores = attempts.map((a) => a.scoreScaled).filter((s): s is number => s != null);
  const avgScore = scores.length
    ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100)
    : null;
  const totalTime = attempts.reduce((n, a) => n + a.totalTimeSec, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/admin/reports/courses" className="text-sm text-accent hover:underline">
          ← All courses
        </Link>
        <h2 className="text-lg font-semibold">{course.title}</h2>
        <StatusPill status={course.status} />
        <FreshnessDot freshness={course.freshness} note={course.freshnessNote} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Learners" value={attempts.length} />
        <StatCard
          label="Completion"
          value={attempts.length ? `${Math.round((completed.length / attempts.length) * 100)}%` : "—"}
          hint={`${completed.length} of ${attempts.length}`}
        />
        <StatCard label="Avg score" value={avgScore != null ? `${avgScore}%` : "—"} />
        <StatCard label="Total time" value={fmtDuration(totalTime)} />
      </div>

      {attempts.length === 0 ? (
        <p className="text-sm text-ink-muted">No attempts yet.</p>
      ) : (
        <div className="space-y-2">
          {attempts.map((a) => {
            const interactions = mergedInteractions(a);
            const confirmed = interactions.filter(
              (i) => interactionKind(i.id ?? "") !== "quiz" && i.learner_response === "true",
            ).length;
            const quiz = interactions.filter((i) => interactionKind(i.id ?? "") === "quiz");
            const quizCorrect = quiz.filter((i) => i.result === "correct").length;
            return (
              <details key={a.id} className="rounded-[12px] border border-line">
                <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 px-4 py-2 text-sm hover:bg-hoverbg">
                  <Link
                    href={`/admin/reports/learners/${a.userId}`}
                    className="font-medium text-accent hover:underline"
                  >
                    {a.user.name ?? a.user.email}
                  </Link>
                  <span className="text-xs text-ink-muted">
                    {a.completionStatus === "completed" ? "✓ completed" : a.completionStatus}
                    {a.successStatus && ` · ${a.successStatus}`}
                    {a.scoreScaled != null && ` · score ${Math.round(a.scoreScaled * 100)}%`}
                    {interactions.length > 0 &&
                      ` · ${confirmed} confirmations${quiz.length ? ` · quiz ${quizCorrect}/${quiz.length}` : ""}`}
                    {" · "}
                    {new Date(a.updatedAt).toLocaleString()}
                  </span>
                </summary>
                <InteractionRows interactions={interactions} />
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
