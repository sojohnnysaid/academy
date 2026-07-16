"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { evaluateRules, grantManualAward } from "@/lib/awards";
import { deleteCourseCascade, deletePathCascade } from "@/lib/content-ops";
import { CONTENT_STATUSES, FRESHNESS_LEVELS } from "@/lib/governance";
import { isRole } from "@/lib/roles";
import { isAdminEmail } from "@/lib/config";
import { wouldCreateCycle } from "@/lib/org";

async function requireAdmin() {
  const user = await requireUser();
  if (!user?.isAdmin) throw new Error("admin only");
  return user;
}

async function requireSuperAdmin() {
  const user = await requireUser();
  if (!user?.isSuperAdmin) throw new Error("super admin only");
  return user;
}

// Role changes are super-admin only. A super admin can't change their own
// role, so the instance always keeps at least one super admin.
export async function setUserRole(formData: FormData) {
  const actor = await requireSuperAdmin();
  const userId = String(formData.get("userId"));
  const role = String(formData.get("role"));
  if (!userId || !isRole(role)) return;
  if (userId === actor.userId) return;
  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target) return;
  // Allowlisted emails are re-promoted on sign-in; don't pretend a demotion stuck.
  if (isAdminEmail(target.email) && role !== "SUPER_ADMIN") return;
  await db.user.update({ where: { id: userId }, data: { role } });
  revalidatePath("/admin/users");
  revalidatePath("/admin/learners");
}

// Org hierarchy: any admin can rewire manager edges. Rejects self/cycles so
// the tree stays a tree.
export async function setUserManager(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId"));
  const managerId = String(formData.get("managerId") ?? "") || null;
  if (!userId) return;
  if (managerId) {
    const users = await db.user.findMany({ select: { id: true, managerId: true } });
    if (wouldCreateCycle(users, userId, managerId)) return;
  }
  await db.user.update({ where: { id: userId }, data: { managerId } });
  revalidatePath("/admin/users");
  revalidatePath("/team");
}

// Completion threshold: when enabled, an attempt counts as completed once
// measured progress reaches the percent, even if the SCO never reports
// "completed". Disabled by default.
export async function updateCourseCompletionRule(
  courseId: string,
  enabled: boolean,
  percent: number,
) {
  await requireAdmin();
  const pct = Math.min(Math.max(Math.round(percent) || 0, 1), 100);
  await db.course.update({
    where: { id: courseId },
    data: { completionPercentEnabled: enabled, completionPercent: pct },
  });
  revalidatePath("/admin/courses");
}

// Agent-driven course generation: Agentic agent (or mock) -> CourseSpec ->
// SCORM zip -> standard ingest. Used with useActionState for feedback.
export type GenerateCourseState = {
  ok?: boolean;
  error?: string;
  courseTitle?: string;
  usedMock?: boolean;
} | null;

export async function generateCourse(
  _prev: GenerateCourseState,
  formData: FormData,
): Promise<GenerateCourseState> {
  await requireAdmin();
  const topic = String(formData.get("topic") ?? "").trim();
  const audience = String(formData.get("audience") ?? "").trim();
  const sectionsRaw = Number(formData.get("sections"));
  const sections = Number.isFinite(sectionsRaw) && sectionsRaw >= 1 ? Math.min(sectionsRaw, 8) : 4;
  if (!topic || !audience) return { error: "Topic and audience are required." };

  const { generateCourseSpec, isAgentConfigured } = await import("@/lib/course-agent");
  const { buildScormPackage } = await import("@/lib/scorm-builder");
  const { ingestCoursePackage } = await import("@/lib/course-ingest");

  try {
    const spec = await generateCourseSpec({ topic, audience, sections });
    const course = await ingestCoursePackage(buildScormPackage(spec));
    revalidatePath("/admin/courses");
    return { ok: true, courseTitle: course.title, usedMock: !isAgentConfigured() };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export async function createPath(formData: FormData) {
  await requireAdmin();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  await db.learningPath.create({
    data: { title, description: String(formData.get("description") ?? "").trim() || null },
  });
  revalidatePath("/admin");
  revalidatePath("/paths");
}

export async function addCourseToPath(formData: FormData) {
  await requireAdmin();
  const pathId = String(formData.get("pathId"));
  const courseId = String(formData.get("courseId"));
  if (!pathId || !courseId) return;
  const max = await db.pathItem.aggregate({ where: { pathId }, _max: { order: true } });
  await db.pathItem
    .create({ data: { pathId, courseId, order: (max._max.order ?? -1) + 1 } })
    .catch(() => {}); // duplicate course in path → no-op
  revalidatePath("/admin");
  revalidatePath("/paths");
}

export async function removePathItem(itemId: string) {
  await requireAdmin();
  await db.pathItem.delete({ where: { id: itemId } });
  revalidatePath("/admin");
  revalidatePath("/paths");
}

export async function deleteCourse(id: string) {
  await requireAdmin();
  await deleteCourseCascade(id);
  revalidatePath("/admin");
  revalidatePath("/paths");
  revalidatePath("/me");
}

// Selective mass-revoke for a learner: delete the chosen attempts (course
// progress), awards, and path enrollments. Scoped to the user id so a
// stale/forged id can't touch other learners' rows.
export async function revokeLearnerItems(
  userId: string,
  attemptIds: string[],
  awardIds: string[],
  enrollmentIds: string[] = [],
) {
  await requireAdmin();
  await db.$transaction([
    db.award.deleteMany({ where: { userId, id: { in: awardIds } } }),
    db.attempt.deleteMany({ where: { userId, id: { in: attemptIds } } }),
    db.enrollment.deleteMany({ where: { userId, id: { in: enrollmentIds } } }),
  ]);
  revalidatePath("/admin");
  revalidatePath("/me");
  revalidatePath("/paths");
}

export async function updatePath(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  if (!id || !title) return;
  await db.learningPath.update({
    where: { id },
    data: { title, description: description || null },
  });
  revalidatePath("/admin");
  revalidatePath("/paths");
}

export async function updateCourseTags(courseId: string, tags: string[]) {
  await requireAdmin();
  const clean = [...new Set(tags.map((t) => t.trim()).filter(Boolean))].slice(0, 20);
  await db.course.update({ where: { id: courseId }, data: { tags: clean } });
  revalidatePath("/admin");
}

export async function deletePath(id: string) {
  await requireAdmin();
  await deletePathCascade(id);
  revalidatePath("/admin");
  revalidatePath("/paths");
  revalidatePath("/me");
}

export async function createBadgeRule(formData: FormData) {
  await requireAdmin();
  const kind = String(formData.get("kind"));
  const courseIds = formData.getAll("courseIds").map(String).filter(Boolean);
  const threshold = Number(formData.get("threshold") ?? 0);
  if (kind === "COURSE_SET" && courseIds.length === 0) return;
  if (kind === "MILESTONE" && threshold < 1) return;
  await db.badgeRule.create({
    data: {
      name: String(formData.get("name") ?? "").trim() || "Untitled badge",
      kind,
      courseIds: kind === "COURSE_SET" ? courseIds : undefined,
      statKey: kind === "MILESTONE" ? "coursesCompleted" : null,
      threshold: kind === "MILESTONE" ? threshold : null,
      role: String(formData.get("role")),
      tier: String(formData.get("tier")),
      title: String(formData.get("title") ?? "").trim() || null,
    },
  });
  revalidatePath("/admin");
}

export async function createCertRule(formData: FormData) {
  await requireAdmin();
  await db.certRule.create({
    data: {
      pathId: String(formData.get("pathId")),
      role: String(formData.get("role")),
      tier: String(formData.get("tier")),
    },
  });
  revalidatePath("/admin");
}

export async function updateBadgeRule(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const kind = String(formData.get("kind"));
  const courseIds = formData.getAll("courseIds").map(String).filter(Boolean);
  const threshold = Number(formData.get("threshold") ?? 0);
  if (!id) return;
  if (kind === "COURSE_SET" && courseIds.length === 0) return;
  if (kind === "MILESTONE" && threshold < 1) return;
  await db.badgeRule.update({
    where: { id },
    data: {
      name: String(formData.get("name") ?? "").trim() || "Untitled badge",
      kind,
      courseIds: kind === "COURSE_SET" ? courseIds : [],
      statKey: kind === "MILESTONE" ? "coursesCompleted" : null,
      threshold: kind === "MILESTONE" ? threshold : null,
      role: String(formData.get("role")),
      tier: String(formData.get("tier")),
      title: String(formData.get("title") ?? "").trim() || null,
    },
  });
  revalidatePath("/admin");
}

export async function deleteBadgeRule(id: string) {
  await requireAdmin();
  await db.badgeRule.delete({ where: { id } });
  revalidatePath("/admin");
}

export async function updateCertRule(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  if (!id) return;
  await db.certRule.update({
    where: { id },
    data: {
      pathId: String(formData.get("pathId")),
      role: String(formData.get("role")),
      tier: String(formData.get("tier")),
    },
  });
  revalidatePath("/admin");
}

export async function deleteCertRule(id: string) {
  await requireAdmin();
  await db.certRule.delete({ where: { id } });
  revalidatePath("/admin");
}

export async function revokeAward(id: string) {
  await requireAdmin();
  await db.award.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/me");
}

export async function grantAward(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId"));
  const kind = String(formData.get("kind")) as "badge" | "cert";
  const role = String(formData.get("role"));
  const tier = String(formData.get("tier"));
  if (!userId || !["badge", "cert"].includes(kind) || !role || !tier) return;
  await grantManualAward({
    userId,
    kind,
    role,
    tier,
    title: String(formData.get("title") ?? "").trim() || null,
    reason: String(formData.get("reason") ?? "").trim() || null,
  });
  revalidatePath("/admin");
  revalidatePath("/me");
}

// ---------------------------------------------------------------------------
// Governance: teams, approvers/delegates, status, freshness
// ---------------------------------------------------------------------------

function revalidateGovernance() {
  revalidatePath("/admin");
  revalidatePath("/admin/teams");
  revalidatePath("/admin/courses");
  revalidatePath("/admin/paths");
}

export async function createTeam(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;
  await db.team
    .create({
      data: { name, description: String(formData.get("description") ?? "").trim() || null },
    })
    .catch(() => {}); // duplicate name → no-op
  revalidateGovernance();
}

export async function updateTeam(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) return;
  await db.team.update({
    where: { id },
    data: { name, description: String(formData.get("description") ?? "").trim() || null },
  });
  revalidateGovernance();
}

// Content survives team deletion (teamId nulls via FK); approver rows scoped
// to the team are pruned here since Approver.scopeId has no FK.
export async function deleteTeam(id: string) {
  await requireAdmin();
  await db.$transaction([
    db.approver.deleteMany({ where: { scopeType: "TEAM", scopeId: id } }),
    db.team.delete({ where: { id } }),
  ]);
  revalidateGovernance();
}

export async function assignCourseToTeam(formData: FormData) {
  await requireAdmin();
  const courseId = String(formData.get("courseId"));
  const teamId = String(formData.get("teamId") ?? "") || null;
  if (!courseId) return;
  await db.course.update({ where: { id: courseId }, data: { teamId } });
  revalidateGovernance();
}

export async function assignPathToTeam(formData: FormData) {
  await requireAdmin();
  const pathId = String(formData.get("pathId"));
  const teamId = String(formData.get("teamId") ?? "") || null;
  if (!pathId) return;
  await db.learningPath.update({ where: { id: pathId }, data: { teamId } });
  revalidateGovernance();
}

const SCOPE_TYPES = ["TEAM", "PATH", "COURSE"];
const DOMAINS = ["CONTENT", "AWARD"];

// Adds an approver, a delegate (delegateForUserId set), or — at path/course
// scope in INHERIT mode — a REMOVE marker that subtracts an inherited
// approver.
export async function addApprover(formData: FormData) {
  await requireAdmin();
  const scopeType = String(formData.get("scopeType"));
  const scopeId = String(formData.get("scopeId"));
  const domain = String(formData.get("domain"));
  const action = String(formData.get("action") ?? "ADD");
  const userId = String(formData.get("userId"));
  const delegateForUserId = String(formData.get("delegateForUserId") ?? "") || null;
  if (!SCOPE_TYPES.includes(scopeType) || !DOMAINS.includes(domain)) return;
  if (!["ADD", "REMOVE"].includes(action) || !scopeId || !userId) return;
  if (action === "REMOVE" && (scopeType === "TEAM" || delegateForUserId)) return;
  await db.approver
    .create({ data: { scopeType, scopeId, domain, action, userId, delegateForUserId } })
    .catch(() => {}); // duplicate entry → no-op
  revalidateGovernance();
}

export async function removeApprover(id: string) {
  await requireAdmin();
  // Also drop delegates that point at the removed principal within the scope.
  const row = await db.approver.findUnique({ where: { id } });
  if (!row) return;
  await db.$transaction([
    db.approver.delete({ where: { id } }),
    ...(row.delegateForUserId
      ? []
      : [
          db.approver.deleteMany({
            where: {
              scopeType: row.scopeType,
              scopeId: row.scopeId,
              domain: row.domain,
              delegateForUserId: row.userId,
            },
          }),
        ]),
  ]);
  revalidateGovernance();
}

export async function setApproverMode(formData: FormData) {
  await requireAdmin();
  const entity = String(formData.get("entity")); // course | path
  const id = String(formData.get("id"));
  const domain = String(formData.get("domain"));
  const mode = String(formData.get("mode"));
  if (!id || !DOMAINS.includes(domain) || !["INHERIT", "OVERRIDE"].includes(mode)) return;
  const data =
    domain === "CONTENT" ? { contentApproverMode: mode } : { awardApproverMode: mode };
  if (entity === "course") await db.course.update({ where: { id }, data });
  else if (entity === "path") await db.learningPath.update({ where: { id }, data });
  revalidateGovernance();
}

export async function setContentStatus(formData: FormData) {
  await requireAdmin();
  const entity = String(formData.get("entity"));
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  if (!id || !(CONTENT_STATUSES as readonly string[]).includes(status)) return;
  if (entity === "course") await db.course.update({ where: { id }, data: { status } });
  else if (entity === "path") await db.learningPath.update({ where: { id }, data: { status } });
  revalidateGovernance();
  revalidatePath("/paths");
}

export async function setFreshness(formData: FormData) {
  const user = await requireAdmin();
  const entity = String(formData.get("entity"));
  const id = String(formData.get("id"));
  const freshness = String(formData.get("freshness"));
  if (!id || !(FRESHNESS_LEVELS as readonly string[]).includes(freshness)) return;
  const data = {
    freshness,
    freshnessNote: String(formData.get("note") ?? "").trim() || null,
    freshnessUpdatedAt: new Date(),
    freshnessUpdatedBy: user.email,
  };
  if (entity === "course") await db.course.update({ where: { id }, data });
  else if (entity === "path") await db.learningPath.update({ where: { id }, data });
  revalidateGovernance();
}

// Rules are normally evaluated when a learner completes a course; this
// re-runs them for everyone so rule edits take effect immediately.
export async function reevaluateAllRules() {
  await requireAdmin();
  const users = await db.user.findMany({ select: { id: true } });
  let badges = 0;
  let certs = 0;
  for (const u of users) {
    const awards = await evaluateRules(u.id);
    badges += awards.filter((a) => a.kind === "badge").length;
    certs += awards.filter((a) => a.kind === "cert").length;
  }
  revalidatePath("/admin");
  revalidatePath("/me");
  return { users: users.length, badges, certs };
}
