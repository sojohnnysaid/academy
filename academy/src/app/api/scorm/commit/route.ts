import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { evaluateRules } from "@/lib/awards";

const bodySchema = z.object({
  courseId: z.string().uuid(),
  cmi: z.record(z.string(), z.unknown()),
  // Present for multi-SCO courses: the manifest item identifier being played.
  scoId: z.string().optional(),
});

type CourseCompletionRule = {
  completionPercentEnabled: boolean;
  completionPercent: number;
};

// cmi.progress_measure (0..1) → percent, or null when absent/unparsable
function progressPercent(progressMeasure: unknown): number | null {
  if (progressMeasure === undefined || progressMeasure === null || progressMeasure === "")
    return null;
  const n = Number(progressMeasure);
  return Number.isFinite(n) ? n * 100 : null;
}

function meetsCompletionThreshold(
  course: CourseCompletionRule,
  percent: number | null,
): boolean {
  return (
    course.completionPercentEnabled && percent !== null && percent >= course.completionPercent
  );
}

// ISO-8601 duration → seconds
function durationToSec(iso: unknown): number {
  if (typeof iso !== "string") return 0;
  const m = /PT(?:(\d+)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?/.exec(iso);
  if (!m) return 0;
  return Math.round(
    Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0),
  );
}

export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  const { courseId, cmi, scoId } = parsed.data;

  const course = await db.course.findUnique({ where: { id: courseId } });
  if (!course) return NextResponse.json({ error: "course not found" }, { status: 404 });

  if (scoId) return commitSco(user.userId, course, scoId, cmi);

  const reportedStatus = (cmi.completion_status as string) ?? "unknown";
  const successStatus = (cmi.success_status as string) || null;
  const score = cmi.score as { scaled?: string | number } | undefined;
  const scoreScaled =
    score?.scaled !== undefined && score.scaled !== "" ? Number(score.scaled) : null;
  const isCompleted =
    reportedStatus === "completed" ||
    meetsCompletionThreshold(course, progressPercent(cmi.progress_measure));
  const completionStatus = isCompleted ? "completed" : reportedStatus;

  const attempt = await db.attempt.upsert({
    where: { userId_courseId: { userId: user.userId, courseId } },
    create: {
      userId: user.userId,
      courseId,
      completionStatus,
      successStatus,
      scoreScaled,
      totalTimeSec: durationToSec(cmi.total_time),
      suspendData: (cmi.suspend_data as string) || null,
      cmi: cmi as object,
      completedAt: isCompleted ? new Date() : null,
    },
    update: {
      completionStatus,
      successStatus,
      scoreScaled,
      totalTimeSec: durationToSec(cmi.total_time),
      suspendData: (cmi.suspend_data as string) || null,
      cmi: cmi as object,
      ...(isCompleted ? { completedAt: new Date() } : {}),
    },
  });

  // Award evaluation on completion transitions (idempotent by schema).
  let newAwards: Awaited<ReturnType<typeof evaluateRules>> = [];
  if (isCompleted) {
    newAwards = await evaluateRules(user.userId);
  }

  return NextResponse.json({
    ok: true,
    attemptId: attempt.id,
    courseComplete: isCompleted,
    newAwards: newAwards.map((a) => ({
      kind: a.kind,
      label: a.label,
      role: a.role,
      tier: a.tier,
      credentialId: a.credentialId,
    })),
  });
}

// Multi-SCO commit: store this SCO's CMI under its manifest identifier, then
// roll course status up from all launchable SCOs (complete = every SCO
// complete; score = mean of SCO scaled scores).
async function commitSco(
  userId: string,
  course: CourseCompletionRule & { id: string; items: unknown },
  scoId: string,
  cmi: Record<string, unknown>,
) {
  const courseId = course.id;
  const existing = await db.attempt.findUnique({
    where: { userId_courseId: { userId, courseId } },
  });
  const scoCmi = { ...((existing?.scoCmi as Record<string, unknown>) ?? {}), [scoId]: cmi };

  const launchable = ((course.items as { identifier?: string; launchHref?: string }[]) ?? [])
    .filter((i) => i.launchHref && i.identifier);
  const scoStatus = (id: string) =>
    ((scoCmi[id] as Record<string, unknown>)?.completion_status as string) ?? "not attempted";
  const completedCount = launchable.filter(
    (i) => scoStatus(i.identifier!) === "completed",
  ).length;
  const allComplete =
    (launchable.length > 0 && completedCount === launchable.length) ||
    meetsCompletionThreshold(
      course,
      launchable.length > 0 ? (completedCount / launchable.length) * 100 : null,
    );

  const scores = launchable
    .map((i) => (scoCmi[i.identifier!] as { score?: { scaled?: string | number } })?.score?.scaled)
    .filter((s): s is string | number => s !== undefined && s !== "")
    .map(Number);
  const scoreScaled = scores.length
    ? scores.reduce((a, b) => a + b, 0) / scores.length
    : null;

  const totalTimeSec = launchable.reduce((sum, i) => {
    const t = (scoCmi[i.identifier!] as { total_time?: unknown })?.total_time;
    return sum + durationToSec(t);
  }, 0);

  const completionStatus = allComplete
    ? "completed"
    : launchable.some((i) => scoStatus(i.identifier!) !== "not attempted")
      ? "incomplete"
      : "not attempted";

  const attempt = await db.attempt.upsert({
    where: { userId_courseId: { userId, courseId } },
    create: {
      userId,
      courseId,
      completionStatus,
      scoreScaled,
      totalTimeSec,
      cmi: cmi as object,
      scoCmi: scoCmi as object,
      currentScoId: scoId,
      completedAt: allComplete ? new Date() : null,
    },
    update: {
      completionStatus,
      scoreScaled,
      totalTimeSec,
      cmi: cmi as object,
      scoCmi: scoCmi as object,
      currentScoId: scoId,
      ...(allComplete && !existing?.completedAt ? { completedAt: new Date() } : {}),
    },
  });

  let newAwards: Awaited<ReturnType<typeof evaluateRules>> = [];
  if (allComplete) newAwards = await evaluateRules(userId);

  return NextResponse.json({
    ok: true,
    attemptId: attempt.id,
    courseComplete: allComplete,
    newAwards: newAwards.map((a) => ({
      kind: a.kind,
      label: a.label,
      role: a.role,
      tier: a.tier,
      credentialId: a.credentialId,
    })),
  });
}
