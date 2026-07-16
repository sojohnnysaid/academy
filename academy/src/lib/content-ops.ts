// Content lifecycle operations shared by the admin server actions and the
// MCP tool surface, so both entry points delete with identical semantics.
import { db } from "@/lib/db";
import { storage } from "@/lib/storage";

// Removes the course, its attempts and path memberships, extracted package
// files, and prunes it from any COURSE_SET badge rules. Awards already
// minted are kept (revoke them separately if needed).
export async function deleteCourseCascade(id: string): Promise<boolean> {
  const course = await db.course.findUnique({ where: { id } });
  if (!course) return false;

  await db.$transaction(async (tx) => {
    await tx.attempt.deleteMany({ where: { courseId: id } });
    await tx.pathItem.deleteMany({ where: { courseId: id } });
    for (const rule of await tx.badgeRule.findMany({ where: { kind: "COURSE_SET" } })) {
      const ids = (rule.courseIds as string[]) ?? [];
      if (ids.includes(id)) {
        await tx.badgeRule.update({
          where: { id: rule.id },
          data: { courseIds: ids.filter((c) => c !== id) },
        });
      }
    }
    await tx.approver.deleteMany({ where: { scopeType: "COURSE", scopeId: id } });
    await tx.course.delete({ where: { id } });
  });
  await storage.deletePrefix(course.storageKey).catch(() => {});
  return true;
}

// Removes the path with its items, enrollments, and cert rules. Certificates
// already awarded are kept.
export async function deletePathCascade(id: string): Promise<boolean> {
  const path = await db.learningPath.findUnique({ where: { id } });
  if (!path) return false;

  await db.$transaction(async (tx) => {
    await tx.enrollment.deleteMany({ where: { pathId: id } });
    const certRules = await tx.certRule.findMany({ where: { pathId: id } });
    await tx.award.updateMany({
      where: { certRuleId: { in: certRules.map((r) => r.id) } },
      data: { certRuleId: null },
    });
    await tx.certRule.deleteMany({ where: { pathId: id } });
    await tx.approver.deleteMany({ where: { scopeType: "PATH", scopeId: id } });
    await tx.learningPath.delete({ where: { id } }); // pathItems cascade
  });
  return true;
}
