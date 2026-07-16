import { db } from "@/lib/db";
import { CourseActionsBar } from "../course-actions-bar";
import { CoursesPanel } from "../courses-panel";
import { getGovernanceContext, getCourseGovernance } from "../governance-data";

export default async function AdminCoursesPage() {
  const courses = await db.course.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { attempts: true, pathItems: true } } },
  });
  const { teams, users } = await getGovernanceContext();
  const governance = new Map(
    await Promise.all(
      courses.map(async (c) => [c.id, await getCourseGovernance(c.id, c.teamId)] as const),
    ),
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Courses</h1>
        <CourseActionsBar />
      </div>
      <div className="mt-4">
        <CoursesPanel
          teams={teams}
          users={users}
          courses={courses.map((c) => {
            const gov = governance.get(c.id);
            return {
              id: c.id,
              title: c.title,
              schema: c.schema,
              tags: (c.tags as string[]) ?? [],
              attempts: c._count.attempts,
              pathCount: c._count.pathItems,
              status: c.status,
              freshness: c.freshness,
              freshnessNote: c.freshnessNote,
              completionPercentEnabled: c.completionPercentEnabled,
              completionPercent: c.completionPercent,
              governance: gov ? { view: gov.view, ownRows: gov.ownRows } : null,
            };
          })}
        />
      </div>
    </div>
  );
}
