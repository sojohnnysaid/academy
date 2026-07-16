import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { badgeEmbedUrl, certImageUrl } from "@/lib/badging";
import { AwardsGallery, type AwardItem } from "./awards-gallery";

export default async function MePage() {
  const user = await requireUser();
  if (!user) redirect("/");

  const [attempts, enrollments, awards, dbUser] = await Promise.all([
    db.attempt.findMany({
      where: { userId: user.userId },
      include: { course: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.enrollment.findMany({
      where: { userId: user.userId },
      include: { path: { include: { items: true } } },
    }),
    db.award.findMany({
      where: { userId: user.userId },
      include: { badgeRule: true, certRule: { include: { path: true } } },
      orderBy: { awardedAt: "desc" },
    }),
    db.user.findUnique({
      where: { id: user.userId },
      include: { manager: { select: { name: true, email: true } } },
    }),
  ]);

  const recipient = user.name ?? user.email;

  // Rule-based awards carry params on the rule; manual grants carry them on
  // the award row itself.
  const items: AwardItem[] = awards.flatMap((a): AwardItem[] => {
    const awardedAt = new Date(a.awardedAt).toLocaleDateString();
    if (a.kind === "badge") {
      const role = a.badgeRule?.role ?? a.role;
      const tier = a.badgeRule?.tier ?? a.tier;
      if (!role || !tier) return [];
      return [{
        id: a.id,
        kind: "badge",
        name: a.badgeRule?.title ?? a.title ?? a.badgeRule?.name ?? "Special award",
        embedUrl: badgeEmbedUrl({
          role,
          tier,
          recipient,
          title: a.badgeRule?.title ?? a.title,
          pose: true,
        }),
        zoomEmbedUrl: badgeEmbedUrl({
          role,
          tier,
          recipient,
          title: a.badgeRule?.title ?? a.title,
        }),
        credentialId: a.credentialId,
        awardedAt,
        tier,
        reason: a.reason,
      }];
    }
    const role = a.certRule?.role ?? a.role;
    const tier = a.certRule?.tier ?? a.tier;
    if (!role || !tier) return [];
    const pathName = a.certRule?.path.title ?? a.title;
    return [{
      id: a.id,
      kind: "cert",
      name: pathName ?? "Certificate",
      imageUrl: certImageUrl({
        role,
        tier,
        recipient,
        credentialId: a.credentialId,
        pathName,
      }),
      credentialId: a.credentialId,
      awardedAt,
      tier,
      reason: a.reason,
    }];
  });

  const completedCourseIds = new Set(
    attempts.filter((a) => a.completionStatus === "completed").map((a) => a.courseId),
  );
  const inProgress = attempts.filter((a) => a.completionStatus !== "completed").length;
  const initials = (user.name ?? user.email)
    .split(/[\s.@_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  const stats = [
    { label: "Courses completed", value: completedCourseIds.size },
    { label: "In progress", value: inProgress },
    { label: "Paths enrolled", value: enrollments.length },
    { label: "Awards earned", value: items.length },
  ];

  return (
    <div className="space-y-12">
      {/* Profile header */}
      <section className="rounded-[20px] border border-line bg-card p-6">
        <div className="flex flex-wrap items-center gap-5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[20px] bg-primary text-xl font-semibold text-on-primary">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-bold tracking-tight">
              {user.name ?? user.email}
            </h1>
            <p className="truncate text-sm text-ink-secondary">{user.email}</p>
            {dbUser?.manager && (
              <p className="mt-0.5 text-xs text-ink-muted">
                Reports to {dbUser.manager.name ?? dbUser.manager.email}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <p className="text-2xl font-bold tabular-nums">{s.value}</p>
                <p className="text-xs text-ink-muted">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Badges & certificates</h2>
        <AwardsGallery items={items} />
      </section>

      <section>
        <h2 className="text-lg font-semibold">Enrolled paths</h2>
        <div className="mt-3 grid gap-2">
          {enrollments.length === 0 && (
            <p className="text-sm text-ink-muted">
              Not enrolled in any paths — <Link href="/paths" className="text-accent hover:underline">browse paths</Link>.
            </p>
          )}
          {enrollments.map((e) => {
            const total = e.path.items.length;
            const done = e.path.items.filter((i) =>
              completedCourseIds.has(i.courseId),
            ).length;
            const pct = total ? Math.round((done / total) * 100) : 0;
            return (
              <Link
                key={e.id}
                href={`/paths/${e.pathId}`}
                className="rounded-[12px] border border-line bg-card px-4 py-3 text-sm transition-colors hover:bg-hoverbg"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{e.path.title}</span>
                  <span className="shrink-0 text-xs text-ink-muted">
                    {e.completedAt
                      ? `✓ completed ${new Date(e.completedAt).toLocaleDateString()}`
                      : `${done}/${total} courses`}
                  </span>
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-primary transition-[width]"
                    style={{ width: `${e.completedAt ? 100 : pct}%` }}
                  />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Course activity</h2>
        <div className="mt-3 grid gap-2">
          {attempts.length === 0 && (
            <p className="text-sm text-ink-muted">No course activity yet.</p>
          )}
          {attempts.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-[12px] border border-line bg-card px-4 py-3 text-sm">
              <div>
                <p className="font-medium">{a.course.title}</p>
                <p className="text-xs text-ink-muted">
                  {a.completionStatus === "completed" ? "Finished" : "In progress"}
                  {a.successStatus === "passed" && " · quiz passed"}
                  {a.successStatus === "failed" && " · quiz not passed"}
                  {a.scoreScaled != null && ` · ${Math.round(a.scoreScaled * 100)}%`}
                </p>
              </div>
              <span className="flex gap-3">
                <Link href={`/results/${a.courseId}`} className="text-accent hover:underline">Results</Link>
                <Link href={`/player/${a.courseId}`} className="text-accent hover:underline">
                  {a.completionStatus === "completed" ? "Review" : "Continue"}
                </Link>
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
