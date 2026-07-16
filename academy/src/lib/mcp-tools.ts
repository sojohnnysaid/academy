// MCP tool surface: every admin/governance "motion" in the Academy exposed
// as a typed tool so a Agentic agent (or any MCP client) can drive the LMS.
//
// Handlers call the same libs as the admin server actions (content-ops,
// awards, course-agent/builder/ingest) — never the FormData actions, which
// require a browser session. Auth happens in the /api/mcp route.
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { CONTENT_STATUSES, FRESHNESS_LEVELS, resolveCourseGovernance, resolvePathGovernance } from "@/lib/governance";
import { deleteCourseCascade, deletePathCascade } from "@/lib/content-ops";
import { evaluateRules, grantManualAward } from "@/lib/awards";
import { isRole } from "@/lib/roles";
import { wouldCreateCycle } from "@/lib/org";

export type McpTool = {
  name: string;
  description: string;
  schema: z.ZodObject<z.ZodRawShape>;
  handler: (args: Record<string, unknown>, callerIdentity: string) => Promise<unknown>;
};

// The admin UI caches aggressively; bust the common pages after writes.
function revalidateAll() {
  for (const p of ["/", "/admin", "/admin/courses", "/admin/paths", "/admin/teams", "/admin/users", "/admin/learners", "/paths", "/me"]) {
    revalidatePath(p);
  }
}

async function userByEmail(email: string) {
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw new Error(`no user with email ${email}`);
  return user;
}

const statusEnum = z.enum(CONTENT_STATUSES);
const freshnessEnum = z.enum(FRESHNESS_LEVELS);
const entityEnum = z.enum(["course", "path"]);

export const MCP_TOOLS: McpTool[] = [
  // ---- read: catalog --------------------------------------------------------
  {
    name: "list_courses",
    description:
      "List all courses with id, title, tags, governance status/freshness, team, and completion-threshold rule.",
    schema: z.object({}),
    handler: async () =>
      db.course.findMany({
        orderBy: { title: "asc" },
        select: {
          id: true, title: true, schema: true, tags: true, createdAt: true,
          status: true, freshness: true, freshnessNote: true, teamId: true,
          completionPercentEnabled: true, completionPercent: true,
        },
      }),
  },
  {
    name: "list_paths",
    description: "List all learning paths with their ordered courses and governance state.",
    schema: z.object({}),
    handler: async () =>
      db.learningPath.findMany({
        orderBy: { title: "asc" },
        select: {
          id: true, title: true, description: true, status: true, freshness: true, teamId: true,
          items: {
            orderBy: { order: "asc" },
            select: { id: true, order: true, course: { select: { id: true, title: true } } },
          },
        },
      }),
  },
  {
    name: "list_teams",
    description: "List teams with the courses and paths they own.",
    schema: z.object({}),
    handler: async () =>
      db.team.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true, name: true, description: true,
          courses: { select: { id: true, title: true } },
          paths: { select: { id: true, title: true } },
        },
      }),
  },
  {
    name: "list_users",
    description: "List registered users with email, name, role (LEARNER/ADMIN/SUPER_ADMIN), and manager email.",
    schema: z.object({}),
    handler: async () => {
      const users = await db.user.findMany({
        orderBy: { email: "asc" },
        select: { id: true, email: true, name: true, role: true, managerId: true },
      });
      const byId = new Map(users.map((u) => [u.id, u.email]));
      return users.map((u) => ({ ...u, managerEmail: u.managerId ? byId.get(u.managerId) ?? null : null }));
    },
  },
  {
    name: "list_award_rules",
    description: "List badge rules (course-set and milestone) and certificate rules (per learning path).",
    schema: z.object({}),
    handler: async () => ({
      badgeRules: await db.badgeRule.findMany({ orderBy: { name: "asc" } }),
      certRules: await db.certRule.findMany({ include: { path: { select: { title: true } } } }),
    }),
  },
  {
    name: "get_learner_progress",
    description:
      "Full progress snapshot for one learner by email: course attempts (status/score), path enrollments, and earned awards.",
    schema: z.object({ email: z.string().describe("Learner's email address") }),
    handler: async (args) => {
      const user = await userByEmail(String(args.email));
      const [attempts, enrollments, awards] = await Promise.all([
        db.attempt.findMany({
          where: { userId: user.id },
          select: {
            id: true, completionStatus: true, successStatus: true, scoreScaled: true,
            totalTimeSec: true, updatedAt: true, course: { select: { id: true, title: true } },
          },
        }),
        db.enrollment.findMany({
          where: { userId: user.id },
          select: { id: true, enrolledAt: true, completedAt: true, path: { select: { id: true, title: true } } },
        }),
        db.award.findMany({
          where: { userId: user.id },
          select: { id: true, kind: true, role: true, tier: true, title: true, reason: true, credentialId: true, awardedAt: true },
        }),
      ]);
      return { user: { id: user.id, email: user.email, name: user.name, role: user.role }, attempts, enrollments, awards };
    },
  },
  {
    name: "get_governance",
    description:
      "Governance state for a course or path: status, freshness, owning team, and effective content/award approvers.",
    schema: z.object({ entity: entityEnum, id: z.string() }),
    handler: async (args) => {
      const state =
        args.entity === "course"
          ? await resolveCourseGovernance(String(args.id))
          : await resolvePathGovernance(String(args.id));
      if (!state) throw new Error("not found");
      return { type: args.entity, id: args.id, ...state };
    },
  },

  // ---- write: content -------------------------------------------------------
  {
    name: "generate_course",
    description:
      "Generate a new SCORM course with the configured Agentic course agent (or a placeholder mock if unconfigured) and publish it to the catalog.",
    schema: z.object({
      topic: z.string().min(1).describe("What the course teaches"),
      audience: z.string().min(1).describe("Who the course is for, e.g. 'new SEs'"),
      sections: z.number().int().min(1).max(8).default(4),
    }),
    handler: async (args) => {
      const { generateCourseSpec, isAgentConfigured } = await import("@/lib/course-agent");
      const { buildScormPackage } = await import("@/lib/scorm-builder");
      const { ingestCoursePackage } = await import("@/lib/course-ingest");
      const spec = await generateCourseSpec({
        topic: String(args.topic),
        audience: String(args.audience),
        sections: Number(args.sections ?? 4),
      });
      const course = await ingestCoursePackage(buildScormPackage(spec));
      revalidateAll();
      return { courseId: course.id, title: course.title, usedMock: !isAgentConfigured() };
    },
  },
  {
    name: "update_course",
    description: "Update a course's tags and/or completion-threshold rule.",
    schema: z.object({
      courseId: z.string(),
      tags: z.array(z.string()).max(20).optional(),
      completionPercentEnabled: z.boolean().optional(),
      completionPercent: z.number().int().min(1).max(100).optional(),
    }),
    handler: async (args) => {
      const data: Record<string, unknown> = {};
      if (args.tags) data.tags = [...new Set((args.tags as string[]).map((t) => t.trim()).filter(Boolean))];
      if (args.completionPercentEnabled !== undefined) data.completionPercentEnabled = args.completionPercentEnabled;
      if (args.completionPercent !== undefined) data.completionPercent = args.completionPercent;
      const course = await db.course.update({ where: { id: String(args.courseId) }, data });
      revalidateAll();
      return { courseId: course.id, title: course.title };
    },
  },
  {
    name: "delete_course",
    description:
      "Delete a course with all learner attempts and path memberships. Awards already minted are kept. Irreversible.",
    schema: z.object({ courseId: z.string() }),
    handler: async (args) => {
      const ok = await deleteCourseCascade(String(args.courseId));
      if (!ok) throw new Error("course not found");
      revalidateAll();
      return { deleted: true };
    },
  },
  {
    name: "create_path",
    description: "Create a learning path, optionally with an ordered list of course ids.",
    schema: z.object({
      title: z.string().min(1),
      description: z.string().optional(),
      courseIds: z.array(z.string()).optional(),
    }),
    handler: async (args) => {
      const path = await db.learningPath.create({
        data: { title: String(args.title).trim(), description: (args.description as string)?.trim() || null },
      });
      const courseIds = (args.courseIds as string[]) ?? [];
      for (let i = 0; i < courseIds.length; i++) {
        await db.pathItem.create({ data: { pathId: path.id, courseId: courseIds[i], order: i } }).catch(() => {});
      }
      revalidateAll();
      return { pathId: path.id, title: path.title, courses: courseIds.length };
    },
  },
  {
    name: "update_path",
    description: "Rename a learning path or update its description.",
    schema: z.object({ pathId: z.string(), title: z.string().min(1).optional(), description: z.string().optional() }),
    handler: async (args) => {
      const data: Record<string, unknown> = {};
      if (args.title) data.title = String(args.title).trim();
      if (args.description !== undefined) data.description = String(args.description).trim() || null;
      const path = await db.learningPath.update({ where: { id: String(args.pathId) }, data });
      revalidateAll();
      return { pathId: path.id, title: path.title };
    },
  },
  {
    name: "delete_path",
    description:
      "Delete a learning path with its enrollments and certificate rules. Certificates already awarded are kept. Irreversible.",
    schema: z.object({ pathId: z.string() }),
    handler: async (args) => {
      const ok = await deletePathCascade(String(args.pathId));
      if (!ok) throw new Error("path not found");
      revalidateAll();
      return { deleted: true };
    },
  },
  {
    name: "add_course_to_path",
    description: "Append a course to a learning path (no-op if already present).",
    schema: z.object({ pathId: z.string(), courseId: z.string() }),
    handler: async (args) => {
      const max = await db.pathItem.aggregate({ where: { pathId: String(args.pathId) }, _max: { order: true } });
      await db.pathItem
        .create({ data: { pathId: String(args.pathId), courseId: String(args.courseId), order: (max._max.order ?? -1) + 1 } })
        .catch(() => {});
      revalidateAll();
      return { added: true };
    },
  },
  {
    name: "remove_course_from_path",
    description: "Remove a course from a learning path.",
    schema: z.object({ pathId: z.string(), courseId: z.string() }),
    handler: async (args) => {
      const { count } = await db.pathItem.deleteMany({
        where: { pathId: String(args.pathId), courseId: String(args.courseId) },
      });
      revalidateAll();
      return { removed: count > 0 };
    },
  },

  // ---- write: governance ----------------------------------------------------
  {
    name: "set_content_status",
    description: `Set the governance status of a course or path. One of: ${CONTENT_STATUSES.join(", ")}.`,
    schema: z.object({ entity: entityEnum, id: z.string(), status: statusEnum }),
    handler: async (args) => {
      const data = { status: String(args.status) };
      if (args.entity === "course") await db.course.update({ where: { id: String(args.id) }, data });
      else await db.learningPath.update({ where: { id: String(args.id) }, data });
      revalidateAll();
      return { updated: true };
    },
  },
  {
    name: "set_freshness",
    description: `Rate the freshness of a course or path (${FRESHNESS_LEVELS.join("/")}) with an optional note. The caller identity is recorded as the reviewer.`,
    schema: z.object({
      entity: entityEnum,
      id: z.string(),
      freshness: freshnessEnum,
      note: z.string().max(500).optional(),
    }),
    handler: async (args, callerIdentity) => {
      const data = {
        freshness: String(args.freshness),
        freshnessNote: (args.note as string)?.trim() || null,
        freshnessUpdatedAt: new Date(),
        freshnessUpdatedBy: callerIdentity,
      };
      if (args.entity === "course") await db.course.update({ where: { id: String(args.id) }, data });
      else await db.learningPath.update({ where: { id: String(args.id) }, data });
      revalidateAll();
      return { updated: true };
    },
  },
  {
    name: "create_team",
    description: "Create a governance team.",
    schema: z.object({ name: z.string().min(1), description: z.string().optional() }),
    handler: async (args) => {
      const team = await db.team.create({
        data: { name: String(args.name).trim(), description: (args.description as string)?.trim() || null },
      });
      revalidateAll();
      return { teamId: team.id, name: team.name };
    },
  },
  {
    name: "delete_team",
    description: "Delete a team. Its courses/paths survive without a team; team-scoped approvers are pruned.",
    schema: z.object({ teamId: z.string() }),
    handler: async (args) => {
      await db.$transaction([
        db.approver.deleteMany({ where: { scopeType: "TEAM", scopeId: String(args.teamId) } }),
        db.team.delete({ where: { id: String(args.teamId) } }),
      ]);
      revalidateAll();
      return { deleted: true };
    },
  },
  {
    name: "assign_to_team",
    description: "Assign a course or path to a team (teamId null clears the assignment).",
    schema: z.object({ entity: entityEnum, id: z.string(), teamId: z.string().nullable() }),
    handler: async (args) => {
      const data = { teamId: (args.teamId as string) || null };
      if (args.entity === "course") await db.course.update({ where: { id: String(args.id) }, data });
      else await db.learningPath.update({ where: { id: String(args.id) }, data });
      revalidateAll();
      return { updated: true };
    },
  },

  // ---- write: learners, enrollment, awards ----------------------------------
  {
    name: "enroll_learner",
    description: "Enroll a learner (by email) in a learning path. No-op if already enrolled.",
    schema: z.object({ email: z.string(), pathId: z.string() }),
    handler: async (args) => {
      const user = await userByEmail(String(args.email));
      await db.enrollment
        .create({ data: { userId: user.id, pathId: String(args.pathId) } })
        .catch(() => {});
      revalidateAll();
      return { enrolled: true };
    },
  },
  {
    name: "unenroll_learner",
    description: "Remove a learner's enrollment from a learning path.",
    schema: z.object({ email: z.string(), pathId: z.string() }),
    handler: async (args) => {
      const user = await userByEmail(String(args.email));
      const { count } = await db.enrollment.deleteMany({
        where: { userId: user.id, pathId: String(args.pathId) },
      });
      revalidateAll();
      return { removed: count > 0 };
    },
  },
  {
    name: "grant_award",
    description:
      "Manually grant a holographic badge or certificate to a learner, with an optional custom title and reason shown to them.",
    schema: z.object({
      email: z.string(),
      kind: z.enum(["badge", "cert"]),
      role: z.string().describe("Badging role code, e.g. AE, SA, TS, SE, SWE"),
      tier: z.string().describe("Badging tier, e.g. foundations, practitioner, professional, expert"),
      title: z.string().optional(),
      reason: z.string().optional(),
    }),
    handler: async (args) => {
      const user = await userByEmail(String(args.email));
      await grantManualAward({
        userId: user.id,
        kind: args.kind as "badge" | "cert",
        role: String(args.role),
        tier: String(args.tier),
        title: (args.title as string)?.trim() || null,
        reason: (args.reason as string)?.trim() || null,
      });
      revalidateAll();
      return { granted: true };
    },
  },
  {
    name: "revoke_award",
    description:
      "Revoke a single award by id (find ids via get_learner_progress). Rules may re-mint it on the next evaluation unless the underlying completions are also removed.",
    schema: z.object({ awardId: z.string() }),
    handler: async (args) => {
      await db.award.delete({ where: { id: String(args.awardId) } });
      revalidateAll();
      return { revoked: true };
    },
  },
  {
    name: "set_user_role",
    description: "Set a user's role: LEARNER, ADMIN, or SUPER_ADMIN.",
    schema: z.object({ email: z.string(), role: z.string() }),
    handler: async (args) => {
      if (!isRole(String(args.role))) throw new Error("role must be LEARNER, ADMIN, or SUPER_ADMIN");
      const user = await userByEmail(String(args.email));
      await db.user.update({ where: { id: user.id }, data: { role: String(args.role) } });
      revalidateAll();
      return { updated: true };
    },
  },
  {
    name: "set_user_manager",
    description: "Set (or clear, with managerEmail null) a user's manager. Rejects cycles in the org tree.",
    schema: z.object({ email: z.string(), managerEmail: z.string().nullable() }),
    handler: async (args) => {
      const user = await userByEmail(String(args.email));
      let managerId: string | null = null;
      if (args.managerEmail) {
        managerId = (await userByEmail(String(args.managerEmail))).id;
        const users = await db.user.findMany({ select: { id: true, managerId: true } });
        if (wouldCreateCycle(users, user.id, managerId)) throw new Error("would create a reporting cycle");
      }
      await db.user.update({ where: { id: user.id }, data: { managerId } });
      revalidateAll();
      return { updated: true };
    },
  },
  {
    name: "reevaluate_award_rules",
    description:
      "Re-run all badge and certificate rules for every user (normally rules run on course completion). Returns how many new awards were minted.",
    schema: z.object({}),
    handler: async () => {
      const users = await db.user.findMany({ select: { id: true } });
      let badges = 0;
      let certs = 0;
      for (const u of users) {
        const awards = await evaluateRules(u.id);
        badges += awards.filter((a) => a.kind === "badge").length;
        certs += awards.filter((a) => a.kind === "cert").length;
      }
      revalidateAll();
      return { usersEvaluated: users.length, newBadges: badges, newCerts: certs };
    },
  },
];

export const toolByName = new Map(MCP_TOOLS.map((t) => [t.name, t]));
