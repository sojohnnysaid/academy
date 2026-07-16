import { db } from "@/lib/db";
import { getBadgeCatalog } from "@/lib/badging";
import { grantAward } from "../actions";
import { RevokeAwardButton } from "../revoke-award-button";
import { SearchSelect } from "../search-select";
import { LearnerRevokeButton } from "../learner-revoke-button";

const inputCls =
  "rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-sm";
const selectCls = `${inputCls} pr-8`;
const btnCls =
  "h-[34px] rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover";

export default async function AdminLearnersPage() {
  const [catalog, awards, learners] = await Promise.all([
    getBadgeCatalog(),
    db.award.findMany({
      include: { user: true, badgeRule: true, certRule: { include: { path: true } } },
      orderBy: { awardedAt: "desc" },
      take: 50,
    }),
    db.user.findMany({
      orderBy: { email: "asc" },
      include: {
        attempts: { include: { course: true }, orderBy: { startedAt: "asc" } },
        awards: {
          include: { badgeRule: true, certRule: { include: { path: true } } },
          orderBy: { awardedAt: "asc" },
        },
        enrollments: { include: { path: true }, orderBy: { enrolledAt: "asc" } },
      },
    }),
  ]);

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Learners & awards</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Grant a badge or certificate directly — for achievements outside course
        rules (events, contributions, legacy credit).
      </p>
      <form action={grantAward} className="mt-3 grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2">
          <SearchSelect
            name="userId"
            required
            placeholder="Find a learner…"
            options={learners.map((u) => ({
              id: u.id,
              label: u.name ?? u.email,
              hint: u.name ? u.email : undefined,
            }))}
          />
          <select name="kind" className={selectCls}>
            <option value="badge">Badge</option>
            <option value="cert">Certificate</option>
          </select>
          <select name="role" className={selectCls} defaultValue="SE">
            {catalog.roles.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
          <select name="tier" className={selectCls} defaultValue="foundations">
            {catalog.tiers.map((t) => (
              <option key={t.id} value={t.id}>{t.name}{t.metal ? ` (${t.metal})` : ""}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            name="title"
            placeholder="Credential title (badge title / cert name)"
            className={`${inputCls} w-72`}
          />
          <input name="reason" placeholder="Reason shown to learner (optional)" className={`${inputCls} w-72`} />
          <button className={btnCls}>Grant award</button>
        </div>
      </form>

      {awards.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-medium text-ink-secondary">Recent awards</h3>
          <ul className="mt-2 grid gap-1 text-sm">
            {awards.map((a) => {
              const label =
                a.badgeRule?.title ?? a.badgeRule?.name ??
                a.certRule?.path.title ?? a.title ??
                (a.kind === "cert" ? "Certificate" : "Badge");
              return (
                <li key={a.id} className="flex items-center justify-between gap-3 rounded-[12px] border border-line bg-card px-4 py-2">
                  <span className="min-w-0 truncate">
                    <span className="font-medium">{label}</span>{" "}
                    <span className="text-ink-muted">
                      · {a.kind} · {a.user.name ?? a.user.email} ·{" "}
                      {new Date(a.awardedAt).toLocaleDateString()}
                      {!a.badgeRule && !a.certRule && " · manual"}
                    </span>
                  </span>
                  <RevokeAwardButton awardId={a.id} label={label} />
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-6 grid gap-2">
        {learners.map((u) => (
          <div key={u.id} className="flex items-baseline justify-between rounded-[12px] border border-line bg-card px-4 py-2 text-sm">
            <span>
              <span className="font-medium">{u.name ?? u.email}</span>
              {u.role !== "LEARNER" && (
                <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-ink-secondary">
                  {u.role === "SUPER_ADMIN" ? "super admin" : "admin"}
                </span>
              )}
            </span>
            <span className="flex items-center gap-3">
              <span className="text-xs text-ink-muted">
                {u.attempts.filter((a) => a.completionStatus === "completed").length} courses
                completed · {u.awards.length} awards
              </span>
              <LearnerRevokeButton
                userId={u.id}
                userLabel={u.name ?? u.email}
                attempts={u.attempts.map((a) => ({
                  id: a.id,
                  courseTitle: a.course.title,
                  completionStatus: a.completionStatus,
                }))}
                awards={u.awards.map((a) => ({
                  id: a.id,
                  kind: a.kind,
                  label:
                    a.badgeRule?.title ?? a.badgeRule?.name ??
                    a.certRule?.path.title ?? a.title ??
                    (a.kind === "cert" ? "Certificate" : "Badge"),
                }))}
                enrollments={u.enrollments.map((e) => ({
                  id: e.id,
                  pathTitle: e.path.title,
                  completed: e.completedAt !== null,
                }))}
              />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
