import Link from "next/link";
import { notFound } from "next/navigation";
import { loadReportData, learnerSlice, RADAR_AXES, fmtDuration } from "@/lib/reporting";
import { RadarChart, ChartLegend, StatCard, PALETTE } from "../../charts";

export default async function LearnerReportDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const data = await loadReportData();
  const user = data.users.find((u) => u.id === userId);
  if (!user) notFound();

  const mine = learnerSlice(data, userId);
  // Cohort average as comparison series: mean of each axis across learners
  // with any activity.
  const activeIds = [...new Set(data.digests.map((d) => d.userId))];
  const cohortSlices = activeIds.map((id) => learnerSlice(data, id));
  const cohortValues = RADAR_AXES.map((a) => {
    const vals = cohortSlices.map((s) => s[a.key]).filter((v): v is number => v != null);
    return vals.length ? Math.round(vals.reduce((x, y) => x + y, 0) / vals.length) : null;
  });

  const series = [
    { label: user.name || user.email, color: PALETTE[0], values: RADAR_AXES.map((a) => mine[a.key]) },
    { label: "All learners avg", color: PALETTE[2], values: cohortValues },
  ];

  const myDigests = data.digests
    .filter((d) => d.userId === userId)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const courseById = new Map(data.courses.map((c) => [c.id, c]));
  const myAwards = data.awards.filter((a) => a.userId === userId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline gap-2">
        <Link href="/admin/reports/learners" className="text-sm text-accent hover:underline">
          ← All learners
        </Link>
        <h2 className="text-lg font-semibold">{user.name || user.email}</h2>
        {user.name && <span className="text-sm text-ink-muted">{user.email}</span>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Courses completed" value={mine.completedCount} hint={`${mine.attempted} attempted`} />
        <StatCard label="Avg score" value={mine.avgScore != null ? `${mine.avgScore}%` : "—"} />
        <StatCard
          label="Quiz accuracy"
          value={mine.quizAccuracy != null ? `${mine.quizAccuracy}%` : "—"}
          hint={mine.quizTotal ? `${mine.quizCorrect}/${mine.quizTotal} correct` : undefined}
        />
        <StatCard
          label="Learning time"
          value={fmtDuration(mine.timeSec)}
          hint={mine.lastActivity ? `last active ${mine.lastActivity.toLocaleDateString()}` : undefined}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[16px] border border-line bg-card p-5">
          <h3 className="font-semibold">Skill radar</h3>
          <div className="mt-2 flex flex-col items-center gap-2">
            <RadarChart axes={RADAR_AXES.map((a) => a.label)} series={series} size={280} />
            <ChartLegend items={series.map((s) => ({ label: s.label, color: s.color }))} />
          </div>
        </section>

        <section className="rounded-[16px] border border-line bg-card p-5">
          <h3 className="font-semibold">Awards ({myAwards.length})</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {myAwards.map((a, i) => (
              <li key={i}>
                <span className="capitalize">{a.kind}</span>
                {a.role && <span className="text-ink-secondary"> · {a.role}</span>}
                {a.tier && <span className="text-ink-muted"> · {a.tier}</span>}
              </li>
            ))}
            {myAwards.length === 0 && <li className="text-xs text-ink-muted">No awards yet.</li>}
          </ul>
        </section>
      </div>

      <section className="rounded-[16px] border border-line bg-card p-5">
        <h3 className="font-semibold">Course activity</h3>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-muted">
              <th className="py-1 font-medium">Course</th>
              <th className="py-1 font-medium">Status</th>
              <th className="py-1 font-medium">Score</th>
              <th className="py-1 font-medium">Quiz</th>
              <th className="py-1 font-medium">Time</th>
              <th className="py-1 font-medium">Last activity</th>
            </tr>
          </thead>
          <tbody>
            {myDigests.map((d) => (
              <tr key={d.courseId} className="border-t border-line">
                <td className="py-1.5">
                  <Link href={`/admin/reports/courses/${d.courseId}`} className="text-accent hover:underline">
                    {courseById.get(d.courseId)?.title ?? d.courseId}
                  </Link>
                </td>
                <td className="py-1.5">
                  {d.completed ? (
                    <span className="text-[var(--theme-success-foreground)]">✓ completed</span>
                  ) : (
                    <span className="text-ink-muted">in progress</span>
                  )}
                </td>
                <td className="py-1.5">{d.score != null ? `${d.score}%` : "—"}</td>
                <td className="py-1.5">{d.quizTotal ? `${d.quizCorrect}/${d.quizTotal}` : "—"}</td>
                <td className="py-1.5">{fmtDuration(d.timeSec)}</td>
                <td className="py-1.5 text-xs text-ink-muted">{d.updatedAt.toLocaleString()}</td>
              </tr>
            ))}
            {myDigests.length === 0 && (
              <tr>
                <td colSpan={6} className="py-2 text-xs text-ink-muted">
                  No course activity yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
