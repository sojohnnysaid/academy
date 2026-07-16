import {
  loadReportData,
  sliceMetrics,
  scopeSlice,
  teamCourseIds,
  RADAR_AXES,
  fmtDuration,
} from "@/lib/reporting";
import { RadarChart, ChartLegend, StatCard, BarList, Donut, PALETTE } from "./charts";

export default async function ReportsOverviewPage() {
  const data = await loadReportData();
  const courseById = new Map(data.courses.map((c) => [c.id, c]));

  const overall = sliceMetrics(
    data.digests,
    courseById,
    data.courses.length * Math.max(new Set(data.digests.map((d) => d.userId)).size, 1),
  );

  const activeLearners = new Set(data.digests.map((d) => d.userId)).size;
  const badges = data.awards.filter((a) => a.kind === "badge").length;
  const certs = data.awards.filter((a) => a.kind === "cert").length;

  // Radar: overall vs each team (top 3 by activity) so gaps stand out.
  const teamSeries = data.teams
    .map((t) => ({ team: t, slice: scopeSlice(data, teamCourseIds(data, t.id)) }))
    .filter((x) => x.slice.attempted > 0)
    .sort((a, b) => b.slice.attempted - a.slice.attempted)
    .slice(0, 3);

  const radarSeries = [
    {
      label: "All activity",
      color: PALETTE[0],
      values: RADAR_AXES.map((a) => overall[a.key]),
    },
    ...teamSeries.map((x, i) => ({
      label: x.team.name,
      color: PALETTE[(i + 1) % PALETTE.length],
      values: RADAR_AXES.map((a) => x.slice[a.key]),
    })),
  ];

  const statusCounts = new Map<string, number>();
  const freshCounts = new Map<string, number>();
  for (const c of data.courses) {
    statusCounts.set(c.status, (statusCounts.get(c.status) ?? 0) + 1);
    freshCounts.set(c.freshness ?? "UNRATED", (freshCounts.get(c.freshness ?? "UNRATED") ?? 0) + 1);
  }

  const courseCompletion = data.courses
    .map((c) => {
      const digests = data.digests.filter((d) => d.courseId === c.id);
      const completed = digests.filter((d) => d.completed).length;
      return {
        label: c.title,
        value: digests.length ? Math.round((completed / digests.length) * 100) : null,
        detail: digests.length ? `${completed}/${digests.length} completed` : "no attempts",
        href: `/admin/reports/courses/${c.id}`,
        attempts: digests.length,
      };
    })
    .sort((a, b) => b.attempts - a.attempts)
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active learners" value={activeLearners} hint={`${data.users.length} signed in total`} />
        <StatCard
          label="Course completions"
          value={overall.completedCount}
          hint={`${overall.attempted} attempts · ${overall.completion ?? 0}% completion`}
        />
        <StatCard label="Badges & certs" value={badges + certs} hint={`${badges} badges · ${certs} certificates`} />
        <StatCard
          label="Learning time"
          value={fmtDuration(overall.timeSec)}
          hint={overall.avgScore != null ? `avg score ${overall.avgScore}%` : "no scores yet"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[16px] border border-line bg-card p-5">
          <h2 className="font-semibold">Health radar</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Overall vs the most active teams. Axes are 0–100.
          </p>
          <div className="mt-2 flex flex-col items-center gap-2">
            <RadarChart axes={RADAR_AXES.map((a) => a.label)} series={radarSeries} size={300} />
            <ChartLegend items={radarSeries.map((s) => ({ label: s.label, color: s.color }))} />
          </div>
        </section>

        <section className="rounded-[16px] border border-line bg-card p-5">
          <h2 className="font-semibold">Most active courses</h2>
          <p className="mt-0.5 text-xs text-ink-muted">Completion rate; click through for per-learner detail.</p>
          <div className="mt-3">
            <BarList items={courseCompletion} />
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[16px] border border-line bg-card p-5">
          <h2 className="font-semibold">Content status</h2>
          <div className="mt-3">
            <Donut
              centerLabel={`${data.courses.length}`}
              segments={[
                { label: "Approved", value: statusCounts.get("APPROVED") ?? 0, color: "#27ae60" },
                { label: "In review", value: statusCounts.get("IN_REVIEW") ?? 0, color: "#e0a106" },
                { label: "Draft", value: statusCounts.get("DRAFT") ?? 0, color: "#9ca3af" },
                { label: "Deprecated", value: statusCounts.get("DEPRECATED") ?? 0, color: "#e02e2a" },
              ]}
            />
          </div>
        </section>
        <section className="rounded-[16px] border border-line bg-card p-5">
          <h2 className="font-semibold">Content freshness</h2>
          <div className="mt-3">
            <Donut
              centerLabel={`${data.courses.length}`}
              segments={[
                { label: "Green", value: freshCounts.get("GREEN") ?? 0, color: "#22c55e" },
                { label: "Yellow", value: freshCounts.get("YELLOW") ?? 0, color: "#eab308" },
                { label: "Red", value: freshCounts.get("RED") ?? 0, color: "#ef4444" },
                { label: "Unrated", value: freshCounts.get("UNRATED") ?? 0, color: "#9ca3af" },
              ]}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
