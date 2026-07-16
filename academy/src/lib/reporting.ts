import { db } from "@/lib/db";

// Reporting aggregations. Everything is loaded in one pass and digested into
// small per-attempt records, then rolled up per learner / course / team /
// path / award-role. Numbers are 0–100 (percent-like) so they can feed the
// radar chart directly; null means "no signal yet" and renders as a gap.

export type Interaction = {
  id?: string;
  type?: string;
  learner_response?: string;
  result?: string;
  description?: string;
};

export function extractInteractions(cmi: unknown): Interaction[] {
  const c = cmi as { interactions?: unknown } | null;
  const raw = c?.interactions;
  if (!raw || typeof raw !== "object") return [];
  const obj = raw as Record<string, unknown> & { childArray?: unknown[] };
  const source = Array.isArray(obj.childArray)
    ? obj.childArray
    : Object.entries(obj)
        .filter(([k]) => /^\d+$/.test(k))
        .map(([, v]) => v);
  return source.filter(
    (i): i is Interaction => typeof i === "object" && i !== null && "id" in i,
  );
}

export const interactionKind = (id: string) =>
  id.startsWith("checklist.")
    ? "checklist"
    : id.startsWith("confirm.")
      ? "confirmation"
      : id.startsWith("quiz.")
        ? "quiz"
        : "other";

// Merge single-SCO (cmi) and multi-SCO (scoCmi) interactions, latest wins.
export function mergedInteractions(a: { cmi: unknown; scoCmi: unknown }): Interaction[] {
  const sources = [a.cmi, ...Object.values((a.scoCmi as Record<string, unknown>) ?? {})];
  const byId = new Map<string, Interaction>();
  for (const src of sources) {
    for (const i of extractInteractions(src)) if (i.id) byId.set(i.id, i);
  }
  return [...byId.values()];
}

export type AttemptDigest = {
  userId: string;
  courseId: string;
  completed: boolean;
  score: number | null; // 0–100
  quizCorrect: number;
  quizTotal: number;
  confirmations: number;
  timeSec: number;
  updatedAt: Date;
};

export type RadarMetrics = {
  completion: number | null; // completed / attempted
  avgScore: number | null;
  quizAccuracy: number | null;
  coverage: number | null; // attempted / catalog size in scope
  freshness: number | null; // freshness of completed content
  engagement: number | null; // recency of activity
};

export const RADAR_AXES: { key: keyof RadarMetrics; label: string }[] = [
  { key: "completion", label: "Completion" },
  { key: "avgScore", label: "Avg score" },
  { key: "quizAccuracy", label: "Quiz accuracy" },
  { key: "coverage", label: "Coverage" },
  { key: "freshness", label: "Freshness" },
  { key: "engagement", label: "Engagement" },
];

const FRESHNESS_VALUE: Record<string, number> = { GREEN: 100, YELLOW: 50, RED: 0 };

function engagementFromLast(last: Date | null, now = new Date()): number | null {
  if (!last) return null;
  const days = (now.getTime() - last.getTime()) / 86_400_000;
  if (days <= 7) return 100;
  if (days >= 90) return 0;
  return Math.round(100 * (1 - (days - 7) / 83));
}

const pct = (num: number, den: number): number | null =>
  den > 0 ? Math.round((num / den) * 100) : null;

const avg = (xs: number[]): number | null =>
  xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

export type CourseLite = {
  id: string;
  title: string;
  teamId: string | null;
  status: string;
  freshness: string | null;
  tags: string[];
};

export type ReportData = {
  users: { id: string; name: string | null; email: string }[];
  courses: CourseLite[];
  teams: { id: string; name: string }[];
  paths: { id: string; title: string; teamId: string | null; courseIds: string[] }[];
  enrollments: { userId: string; pathId: string; completedAt: Date | null }[];
  awards: { userId: string; kind: string; role: string | null; tier: string | null }[];
  digests: AttemptDigest[];
};

export async function loadReportData(): Promise<ReportData> {
  const [users, courses, teams, paths, enrollments, awards, attempts] = await Promise.all([
    db.user.findMany({ select: { id: true, name: true, email: true }, orderBy: { email: "asc" } }),
    db.course.findMany({
      select: { id: true, title: true, teamId: true, status: true, freshness: true, tags: true },
      orderBy: { title: "asc" },
    }),
    db.team.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.learningPath.findMany({
      select: { id: true, title: true, teamId: true, items: { select: { courseId: true } } },
      orderBy: { title: "asc" },
    }),
    db.enrollment.findMany({ select: { userId: true, pathId: true, completedAt: true } }),
    db.award.findMany({ select: { userId: true, kind: true, role: true, tier: true } }),
    db.attempt.findMany(),
  ]);

  const digests: AttemptDigest[] = attempts.map((a) => {
    const interactions = mergedInteractions(a);
    const quiz = interactions.filter((i) => interactionKind(i.id ?? "") === "quiz");
    return {
      userId: a.userId,
      courseId: a.courseId,
      completed: a.completionStatus === "completed",
      score: a.scoreScaled != null ? Math.round(a.scoreScaled * 100) : null,
      quizCorrect: quiz.filter((i) => i.result === "correct").length,
      quizTotal: quiz.length,
      confirmations: interactions.filter(
        (i) => interactionKind(i.id ?? "") !== "quiz" && i.learner_response === "true",
      ).length,
      timeSec: a.totalTimeSec,
      updatedAt: a.updatedAt,
    };
  });

  return {
    users,
    courses: courses.map((c) => ({ ...c, tags: (c.tags as string[]) ?? [] })),
    teams,
    paths: paths.map((p) => ({
      id: p.id,
      title: p.title,
      teamId: p.teamId,
      courseIds: p.items.map((i) => i.courseId),
    })),
    enrollments,
    awards,
    digests,
  };
}

// Radar + headline stats for any slice: `digests` already filtered to the
// scope, `catalogSize` = how many courses count as "everything" for coverage
// (per-learner: whole catalog; per-team/path: that scope's courses × cohort).
export function sliceMetrics(
  digests: AttemptDigest[],
  courseById: Map<string, CourseLite>,
  catalogSize: number,
): RadarMetrics & {
  attempted: number;
  completedCount: number;
  quizCorrect: number;
  quizTotal: number;
  timeSec: number;
  lastActivity: Date | null;
} {
  const completed = digests.filter((d) => d.completed);
  const scores = digests.map((d) => d.score).filter((s): s is number => s != null);
  const quizCorrect = digests.reduce((n, d) => n + d.quizCorrect, 0);
  const quizTotal = digests.reduce((n, d) => n + d.quizTotal, 0);
  const freshVals = completed
    .map((d) => courseById.get(d.courseId)?.freshness)
    .map((f) => (f ? FRESHNESS_VALUE[f] : undefined))
    .filter((v): v is number => v !== undefined);
  const lastActivity = digests.length
    ? digests.reduce((m, d) => (d.updatedAt > m ? d.updatedAt : m), digests[0].updatedAt)
    : null;

  return {
    completion: pct(completed.length, digests.length),
    avgScore: avg(scores),
    quizAccuracy: pct(quizCorrect, quizTotal),
    coverage: pct(digests.length, catalogSize),
    freshness: avg(freshVals),
    engagement: engagementFromLast(lastActivity),
    attempted: digests.length,
    completedCount: completed.length,
    quizCorrect,
    quizTotal,
    timeSec: digests.reduce((n, d) => n + d.timeSec, 0),
    lastActivity,
  };
}

export function learnerSlice(data: ReportData, userId: string) {
  const courseById = new Map(data.courses.map((c) => [c.id, c]));
  return sliceMetrics(
    data.digests.filter((d) => d.userId === userId),
    courseById,
    data.courses.length,
  );
}

// Team scope: attempts on the team's courses plus courses in the team's
// paths. Coverage = attempts / (scope courses × learners who touched them,
// min 1 learner) — a breadth signal, not a strict assignment measure.
export function scopeSlice(data: ReportData, courseIds: string[]) {
  const courseById = new Map(data.courses.map((c) => [c.id, c]));
  const idSet = new Set(courseIds);
  const digests = data.digests.filter((d) => idSet.has(d.courseId));
  const learners = new Set(digests.map((d) => d.userId)).size;
  return {
    ...sliceMetrics(digests, courseById, courseIds.length * Math.max(learners, 1)),
    learners,
  };
}

export function teamCourseIds(data: ReportData, teamId: string): string[] {
  const ids = new Set(data.courses.filter((c) => c.teamId === teamId).map((c) => c.id));
  for (const p of data.paths.filter((p) => p.teamId === teamId)) {
    for (const cid of p.courseIds) ids.add(cid);
  }
  return [...ids];
}

// Role scope: everyone holding an award with this role, measured across the
// whole catalog (roles are credential roles from the badging service).
export function roleSlice(data: ReportData, role: string) {
  const courseById = new Map(data.courses.map((c) => [c.id, c]));
  const userIds = new Set(data.awards.filter((a) => a.role === role).map((a) => a.userId));
  const digests = data.digests.filter((d) => userIds.has(d.userId));
  return {
    ...sliceMetrics(digests, courseById, data.courses.length * Math.max(userIds.size, 1)),
    learners: userIds.size,
  };
}

export function fmtDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
