import { loadReportData, learnerSlice } from "@/lib/reporting";
import { ReportList } from "../report-list";

export default async function LearnerReportsPage() {
  const data = await loadReportData();

  const rows = data.users
    .map((u) => {
      const s = learnerSlice(data, u.id);
      const awardCount = data.awards.filter((a) => a.userId === u.id).length;
      return {
        id: u.id,
        href: `/admin/reports/learners/${u.id}`,
        title: u.name || u.email,
        subtitle: u.name ? u.email : undefined,
        keywords: u.email,
        stats: [
          `${s.completedCount}/${s.attempted} completed`,
          ...(s.avgScore != null ? [`avg ${s.avgScore}%`] : []),
          ...(awardCount > 0 ? [`${awardCount} ${awardCount === 1 ? "award" : "awards"}`] : []),
        ],
        bar: s.completion,
        activity: s.lastActivity?.getTime() ?? 0,
      };
    })
    .sort((a, b) => b.activity - a.activity);

  return (
    <ReportList
      rows={rows}
      placeholder="Search learners by name or email…"
      emptyText="No learners yet."
    />
  );
}
