import { db } from "@/lib/db";
import { getBadgeCatalog } from "@/lib/badging";
import {
  BadgeRuleEditor,
  CertRuleEditor,
  NewBadgeRuleButton,
  NewCertRuleButton,
} from "../rule-editors";
import { ReevaluateButton } from "../reevaluate-button";

export default async function AdminRulesPage() {
  const [badgeRules, certRules, courses, paths, catalog] = await Promise.all([
    db.badgeRule.findMany({ orderBy: { name: "asc" } }),
    db.certRule.findMany({ include: { path: true } }),
    db.course.findMany({ orderBy: { title: "asc" } }),
    db.learningPath.findMany({ orderBy: { title: "asc" } }),
    getBadgeCatalog(),
  ]);

  const courseOptions = courses.map((c) => ({ id: c.id, name: c.title }));
  const pathOptions = paths.map((p) => ({ id: p.id, name: p.title }));

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Badge & cert rules</h1>
        {!catalog.online && (
          <p className="mt-2 rounded-[8px] bg-[var(--theme-warning-background)] px-4 py-2 text-sm text-[var(--theme-warning-text)]">
            Badging service is unreachable — role/tier lists are fallbacks and awards
            will mint without visuals until it&apos;s back.
          </p>
        )}
      </div>

      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Badge rules</h2>
          <span className="flex items-center gap-2">
            <ReevaluateButton />
            <NewBadgeRuleButton courses={courseOptions} roles={catalog.roles} tiers={catalog.tiers} />
          </span>
        </div>
        <p className="mt-1 text-sm text-ink-muted">
          Badges are awarded when a user completes a set of courses, or reaches a
          milestone (total courses completed). Rules run automatically on course
          completion; use re-evaluate after editing rules.
        </p>
        <ul className="mt-4 space-y-1 text-sm">
          {badgeRules.map((r) => (
            <BadgeRuleEditor
              key={r.id}
              rule={{
                id: r.id,
                name: r.name,
                kind: r.kind,
                courseIds: (r.courseIds as string[]) ?? [],
                threshold: r.threshold,
                role: r.role,
                tier: r.tier,
                title: r.title,
              }}
              courses={courseOptions}
              roles={catalog.roles}
              tiers={catalog.tiers}
            />
          ))}
          {badgeRules.length === 0 && (
            <p className="text-sm text-ink-muted">No badge rules yet.</p>
          )}
        </ul>
      </section>

      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Certificate rules</h2>
          <NewCertRuleButton paths={pathOptions} roles={catalog.roles} tiers={catalog.tiers} />
        </div>
        <p className="mt-1 text-sm text-ink-muted">
          Certificates are awarded when a learning path is completed; the path title
          becomes the certificate name.
        </p>
        <ul className="mt-4 space-y-1 text-sm">
          {certRules.map((r) => (
            <CertRuleEditor
              key={r.id}
              rule={{ id: r.id, pathId: r.pathId, pathTitle: r.path.title, role: r.role, tier: r.tier }}
              paths={pathOptions}
              roles={catalog.roles}
              tiers={catalog.tiers}
            />
          ))}
          {certRules.length === 0 && (
            <p className="text-sm text-ink-muted">No certificate rules yet.</p>
          )}
        </ul>
      </section>
    </div>
  );
}
