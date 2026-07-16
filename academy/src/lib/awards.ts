// Awarding engine (spike 06 + spike 05): evaluates badge/cert rules after a
// completion and mints credentials via the badging service.
import { db } from "./db";
import { config } from "./config";
import crypto from "node:crypto";

async function completedCourseIds(userId: string): Promise<Set<string>> {
  const rows = await db.attempt.findMany({
    where: { userId, completionStatus: "completed" },
    select: { courseId: true },
  });
  return new Set(rows.map((r) => r.courseId));
}

export async function pathProgress(userId: string, pathId: string) {
  const items = await db.pathItem.findMany({ where: { pathId, required: true } });
  const done = await completedCourseIds(userId);
  const completed = items.filter((i) => done.has(i.courseId)).length;
  return { completed, total: items.length, isComplete: items.length > 0 && completed === items.length };
}

async function mintAssertion(params: {
  role: string; tier: string; recipient: string; email: string;
  credentialId: string; title?: string | null; pathName?: string | null;
}) {
  try {
    const q = new URLSearchParams({
      role: params.role,
      tier: params.tier,
      recipient: params.recipient,
      email: params.email,
      credentialId: params.credentialId,
    });
    if (params.title) q.set("title", params.title);
    else if (params.pathName) q.set("pathName", params.pathName);
    const res = await fetch(`${config.badgeSvc}/api/openbadge?${q}`);
    if (!res.ok) return null;
    return (await res.json()) as object;
  } catch {
    // Badging service being down shouldn't block the award itself;
    // the assertion can be re-fetched later from the stored rule params.
    return null;
  }
}

// Manual grant by an admin — no rule; badging params live on the Award row.
export async function grantManualAward(params: {
  userId: string;
  kind: "badge" | "cert";
  role: string;
  tier: string;
  title?: string | null; // badge title / cert path name
  reason?: string | null;
}) {
  const user = await db.user.findUnique({ where: { id: params.userId } });
  if (!user) throw new Error("user not found");
  const recipient = user.name ?? user.email;

  const credentialId = (
    params.kind === "cert"
      ? `GTA-CERT-${crypto.randomBytes(4).toString("hex")}`
      : `GTA-${params.role}-${params.tier}-${crypto.randomBytes(4).toString("hex")}`
  ).toUpperCase();

  const assertion = await mintAssertion({
    role: params.role,
    tier: params.tier,
    recipient,
    email: user.email,
    credentialId,
    title: params.kind === "badge" ? params.title : null,
    pathName: params.kind === "cert" ? params.title : null,
  });

  return db.award.create({
    data: {
      userId: params.userId,
      kind: params.kind,
      role: params.role,
      tier: params.tier,
      title: params.title?.trim() || null,
      reason: params.reason?.trim() || null,
      credentialId,
      assertion: assertion ?? undefined,
    },
  });
}

export async function evaluateRules(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return [];
  const recipient = user.name ?? user.email;
  const done = await completedCourseIds(userId);
  // Award rows plus a display label so callers (player reward modal, admin
  // summaries) don't need to re-join the rule tables.
  const newAwards: (Awaited<ReturnType<typeof db.award.create>> & {
    label: string;
    role: string;
    tier: string;
  })[] = [];

  for (const rule of await db.badgeRule.findMany({ where: { active: true } })) {
    const earned =
      rule.kind === "COURSE_SET"
        ? ((rule.courseIds as string[]) ?? []).every((id) => done.has(id))
        : rule.statKey === "coursesCompleted" && done.size >= (rule.threshold ?? Infinity);
    if (!earned) continue;
    const exists = await db.award.findFirst({ where: { userId, badgeRuleId: rule.id } });
    if (exists) continue;

    const credentialId =
      `GTA-${rule.role}-${rule.tier}-${crypto.randomBytes(4).toString("hex")}`.toUpperCase();
    const assertion = await mintAssertion({
      role: rule.role, tier: rule.tier, recipient, email: user.email,
      credentialId, title: rule.title,
    });
    newAwards.push({
      ...(await db.award.create({
        data: { userId, kind: "badge", badgeRuleId: rule.id, credentialId, assertion: assertion ?? undefined },
      })),
      label: rule.title ?? rule.name,
      role: rule.role,
      tier: rule.tier,
    });
  }

  for (const rule of await db.certRule.findMany({ where: { active: true }, include: { path: true } })) {
    const prog = await pathProgress(userId, rule.pathId);
    if (!prog.isComplete) continue;
    const exists = await db.award.findFirst({ where: { userId, certRuleId: rule.id } });
    if (exists) continue;

    const credentialId = `GTA-CERT-${crypto.randomBytes(4).toString("hex")}`.toUpperCase();
    const assertion = await mintAssertion({
      role: rule.role, tier: rule.tier, recipient, email: user.email,
      credentialId, pathName: rule.path.title,
    });
    newAwards.push({
      ...(await db.award.create({
        data: { userId, kind: "cert", certRuleId: rule.id, credentialId, assertion: assertion ?? undefined },
      })),
      label: rule.path.title,
      role: rule.role,
      tier: rule.tier,
    });
    await db.enrollment.updateMany({
      where: { userId, pathId: rule.pathId, completedAt: null },
      data: { completedAt: new Date() },
    });
  }

  return newAwards;
}
