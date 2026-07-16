import { loadReportData } from "@/lib/reporting";
import { ReportList } from "../report-list";

export default async function CourseReportsPage() {
  const data = await loadReportData();

  const rows = data.courses.map((c) => {
    const digests = data.digests.filter((d) => d.courseId === c.id);
    const completed = digests.filter((d) => d.completed).length;
    const scores = digests.map((d) => d.score).filter((s): s is number => s != null);
    const avgScore = scores.length
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : null;
    const completion = digests.length ? Math.round((completed / digests.length) * 100) : null;
    return {
      id: c.id,
      href: `/admin/reports/courses/${c.id}`,
      title: c.title,
      subtitle: c.tags.join(", ") || undefined,
      keywords: `${c.status} ${c.freshness ?? ""} ${c.tags.join(" ")}`,
      stats: [
        `${digests.length} ${digests.length === 1 ? "learner" : "learners"}`,
        completion != null ? `${completion}% completed` : "no attempts",
        ...(avgScore != null ? [`avg ${avgScore}%`] : []),
      ],
      bar: completion,
    };
  });

  return (
    <ReportList
      rows={rows}
      placeholder="Search courses by title, tag, or status…"
      emptyText="No courses yet."
    />
  );
}
