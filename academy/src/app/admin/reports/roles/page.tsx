import { loadReportData, roleSlice, RADAR_AXES, fmtDuration } from "@/lib/reporting";
import { RadarChart, ChartLegend, StatCard, PALETTE } from "../charts";

// Role = credential role on earned badges/certs (from the badging service),
// e.g. "solutions-engineer". Groups learners by the roles they hold.
export default async function RoleReportsPage() {
  const data = await loadReportData();
  const roles = [...new Set(data.awards.map((a) => a.role).filter((r): r is string => !!r))].sort();

  const slices = roles.map((role) => ({ role, slice: roleSlice(data, role) }));
  const withActivity = slices.filter((s) => s.slice.attempted > 0);
  const series = withActivity.slice(0, PALETTE.length).map((s, i) => ({
    label: s.role,
    color: PALETTE[i % PALETTE.length],
    values: RADAR_AXES.map((a) => s.slice[a.key]),
  }));

  return (
    <div className="space-y-5">
      {roles.length === 0 ? (
        <p className="text-sm text-ink-muted">
          No credential roles yet — roles appear here once badges or certificates are awarded.
        </p>
      ) : (
        <>
          {series.length > 0 && (
            <section className="rounded-[16px] border border-line bg-card p-5">
              <h2 className="font-semibold">Role comparison</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Learners grouped by the credential roles they hold.
              </p>
              <div className="mt-2 flex flex-col items-center gap-2">
                <RadarChart axes={RADAR_AXES.map((a) => a.label)} series={series} size={320} />
                <ChartLegend items={series.map((s) => ({ label: s.label, color: s.color }))} />
              </div>
            </section>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {slices.map(({ role, slice }) => (
              <section key={role} className="rounded-[16px] border border-line bg-card p-5">
                <h3 className="font-semibold">{role}</h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {slice.learners} {slice.learners === 1 ? "credential holder" : "credential holders"}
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
