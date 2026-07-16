// Exercises the queries the LMS needs: path progress, rule evaluation
// (course-set, milestone, cert-on-path-completion), idempotent awards.
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

// --- seed -------------------------------------------------------------------
const user = await db.user.create({
  data: { agenticSub: 'B47E...CF2', email: 'john.yzaguirre@agentic.com', name: 'John Yzaguirre' },
});
const courses = await Promise.all(
  ['Intro to Agentic', 'MCP Basics', 'Tool Calling', 'Graph-RAG Deep Dive'].map((title, i) =>
    db.course.create({ data: { title, storageKey: `courses/c${i}`, launchHref: 'index.html' } })),
);
const path = await db.learningPath.create({
  data: {
    title: 'Enterprise Graph-RAG Onboarding',
    items: { create: courses.slice(0, 3).map((c, i) => ({ courseId: c.id, order: i })) },
  },
});
await db.enrollment.create({ data: { userId: user.id, pathId: path.id } });

const badgeRuleSet = await db.badgeRule.create({
  data: { name: 'MCP Starter', kind: 'COURSE_SET', role: 'SWE', tier: 'foundations',
          courseIdsJson: JSON.stringify([courses[1].id, courses[2].id]) },
});
const badgeRuleMilestone = await db.badgeRule.create({
  data: { name: 'Course Grinder', kind: 'MILESTONE', statKey: 'coursesCompleted',
          threshold: 3, role: 'SWE', tier: 'practitioner' },
});
const certRule = await db.certRule.create({
  data: { pathId: path.id, role: 'SE', tier: 'practitioner' },
});

// --- helper: the awarding engine's queries ----------------------------------
async function completedCourseIds(userId) {
  const rows = await db.attempt.findMany({
    where: { userId, completionStatus: 'completed' }, select: { courseId: true },
  });
  return new Set(rows.map((r) => r.courseId));
}

async function pathProgress(userId, pathId) {
  const items = await db.pathItem.findMany({ where: { pathId, required: true } });
  const done = await completedCourseIds(userId);
  const completed = items.filter((i) => done.has(i.courseId)).length;
  return { completed, total: items.length, isComplete: completed === items.length };
}

async function evaluateRules(userId) {
  const done = await completedCourseIds(userId);
  const newAwards = [];

  for (const rule of await db.badgeRule.findMany({ where: { active: true } })) {
    const earned = rule.kind === 'COURSE_SET'
      ? JSON.parse(rule.courseIdsJson).every((id) => done.has(id))
      : rule.statKey === 'coursesCompleted' && done.size >= rule.threshold;
    if (!earned) continue;
    // unique(userId,badgeRuleId) makes double-award impossible; skip if present
    const exists = await db.award.findFirst({ where: { userId, badgeRuleId: rule.id } });
    if (!exists) {
      newAwards.push(await db.award.create({
        data: { userId, kind: 'badge', badgeRuleId: rule.id,
                credentialId: `GTA-${rule.role}-${rule.tier}-${rule.id.slice(0, 8)}` },
      }));
    }
  }

  for (const rule of await db.certRule.findMany({ where: { active: true } })) {
    const prog = await pathProgress(userId, rule.pathId);
    if (!prog.isComplete) continue;
    const exists = await db.award.findFirst({ where: { userId, certRuleId: rule.id } });
    if (!exists) {
      newAwards.push(await db.award.create({
        data: { userId, kind: 'cert', certRuleId: rule.id,
                credentialId: `GTA-CERT-${rule.id.slice(0, 8)}` },
      }));
      await db.enrollment.update({
        where: { userId_pathId: { userId, pathId: rule.pathId } },
        data: { completedAt: new Date() },
      });
    }
  }
  return newAwards;
}

const complete = (courseId) => db.attempt.upsert({
  where: { userId_courseId: { userId: user.id, courseId } },
  create: { userId: user.id, courseId, completionStatus: 'completed', completedAt: new Date() },
  update: { completionStatus: 'completed', completedAt: new Date() },
});

// --- scenario ----------------------------------------------------------------
// Complete course 0 → progress 1/3, no awards
await complete(courses[0].id);
assert.deepEqual(await pathProgress(user.id, path.id), { completed: 1, total: 3, isComplete: false });
assert.equal((await evaluateRules(user.id)).length, 0);

// Complete course 1 → still nothing (course set needs 1 AND 2)
await complete(courses[1].id);
assert.equal((await evaluateRules(user.id)).length, 0);

// Complete course 2 → COURSE_SET badge + MILESTONE badge (3 courses) + path cert, all at once
await complete(courses[2].id);
const awards = await evaluateRules(user.id);
assert.deepEqual(awards.map((a) => a.kind).sort(), ['badge', 'badge', 'cert']);

// Path is complete, enrollment stamped
assert.equal((await pathProgress(user.id, path.id)).isComplete, true);
const enr = await db.enrollment.findUnique({ where: { userId_pathId: { userId: user.id, pathId: path.id } } });
assert.ok(enr.completedAt);

// Idempotent: re-running the engine awards nothing new
assert.equal((await evaluateRules(user.id)).length, 0);

// Completing a 4th course doesn't re-fire the milestone (already earned)
await complete(courses[3].id);
assert.equal((await evaluateRules(user.id)).length, 0);
assert.equal(await db.award.count({ where: { userId: user.id } }), 3);

console.log('prisma progress model: all assertions passed');
await db.$disconnect();
