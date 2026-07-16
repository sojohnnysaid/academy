import Link from "next/link";
import { loadReportData, scopeSlice, teamCourseIds, RADAR_AXES, fmtDuration } from "@/lib/reporting";
import { RadarChart, ChartLegend, StatCard, PALETTE } from "../charts";

export default async function TeamReportsPage() {
  const data = await loadReportData();

  const teams = data.teams.map((t) => {
    const courseIds = teamCourseIds(data, t.id);
    return { team: t, courseIds, slice: scopeSlice(data, courseIds) };
  });

  const withActivity = teams.filter((t) => t.slice.attempted > 0);
  const series = withActivity.slice(0, PALETTE.length).map((t, i) => ({
    label: t.team.name,
    color: PALETTE[i % PALETTE.length],
    values: RADAR_AXES.map((a) => t.slice[a.key]),
  }));

  return (
    <div className="space-y-5">
      {data.teams.length === 0 ? (
        <p className="text-sm text-ink-muted">
          No teams yet — create them under{" "}
          <Link href="/admin/teams" className="text-accent hover:underline">
            Teams &amp; governance
          </Link>{" "}
          and assign courses/paths to see team-level analytics.
        </p>
      ) : (
        <>
          {series.length > 0 && (
            <section className="rounded-[16px] border border-line bg-card p-5">
              <h2 className="font-semibold">Team comparison</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Overlaid health radar for teams with activity (up to {PALETTE.length}).
              </p>
              <div className="mt-2 flex flex-col items-center gap-2">
                <RadarChart axes={RADAR_AXES.map((a) => a.label)} series={series} size={320} />
                <ChartLegend items={series.map((s) => ({ label: s.label, color: s.color }))} />
              </div>
            </section>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {teams.map(({ team, courseIds, slice }) => (
              <section key={team.id} className="rounded-[16px] border border-line bg-card p-5">
                <h3 className="font-semibold">{team.name}</h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {courseIds.length} {courseIds.length === 1 ? "course" : "courses"} in scope ·{" "}
                  {slice.learners} {slice.learners === 1 ? "learner" : "learners"} active
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <StatCard
                    label="Completion"
                    value={slice.completion != null ? `${slice.completion}%` : "—"}
                    hint={`${slice.completedCount}/${slice.attempted} attempts`}
                  />
                  <StatCard label="Avg score" value={slice.avgScore != null ? `${slice.avgScore}%` : "—"} />
                  <StatCard
                    label="Quiz accuracy"
                    value={slice.quizAccuracy != null ? `${slice.quizAccuracy}%` : "—"}
                  />
                  <StatCard label="Time invested" value={fmtDuration(slice.timeSec)} />
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
