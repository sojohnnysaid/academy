import { loadReportData, scopeSlice, RADAR_AXES } from "@/lib/reporting";
import { RadarChart, ChartLegend, PALETTE } from "../charts";
import { ReportList } from "../report-list";

export default async function PathReportsPage() {
  const data = await loadReportData();
  const teamById = new Map(data.teams.map((t) => [t.id, t.name]));

  const paths = data.paths.map((p) => {
    const slice = scopeSlice(data, p.courseIds);
    const enrolled = data.enrollments.filter((e) => e.pathId === p.id);
    const finished = enrolled.filter((e) => e.completedAt).length;
    return { path: p, slice, enrolled: enrolled.length, finished };
  });

  const withActivity = paths.filter((p) => p.slice.attempted > 0);
  const series = withActivity.slice(0, PALETTE.length).map((p, i) => ({
    label: p.path.title,
    color: PALETTE[i % PALETTE.length],
    values: RADAR_AXES.map((a) => p.slice[a.key]),
  }));

  const rows = paths.map(({ path, slice, enrolled, finished }) => ({
    id: path.id,
    // No dedicated path detail page; deep-link to path admin.
    href: `/admin/paths`,
    title: path.title,
    subtitle: path.teamId ? teamById.get(path.teamId) : undefined,
    stats: [
      `${enrolled} enrolled`,
      `${finished} finished`,
      slice.completion != null ? `${slice.completion}% course completion` : "no activity",
    ],
    bar: enrolled ? Math.round((finished / enrolled) * 100) : null,
  }));

  return (
    <div className="space-y-5">
      {series.length > 0 && (
        <section className="rounded-[16px] border border-line bg-card p-5">
          <h2 className="font-semibold">Path comparison</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Health radar per learning path (paths with activity, up to {PALETTE.length}).
          </p>
          <div className="mt-2 flex flex-col items-center gap-2">
            <RadarChart axes={RADAR_AXES.map((a) => a.label)} series={series} size={320} />
            <ChartLegend items={series.map((s) => ({ label: s.label, color: s.color }))} />
          </div>
        </section>
      )}
      <ReportList rows={rows} placeholder="Search learning paths…" emptyText="No learning paths yet." />
    </div>
  );
}
