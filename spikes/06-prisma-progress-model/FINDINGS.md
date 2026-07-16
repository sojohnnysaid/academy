# Spike 06 — Findings: Prisma progress & rules data model

**Verdict: GO.** Self-verified via automated assertions (`node test.mjs`,
all passing on SQLite; provider swaps to postgres unchanged for the build).

## What the scenario proved

Seeded a user, 4 courses, a 3-course learning path, one COURSE_SET badge
rule, one MILESTONE rule (coursesCompleted ≥ 3), one cert rule, then drove
course completions through the awarding engine:

- Path progress query (completed/total/isComplete) is a simple join between
  required PathItems and completed Attempts.
- Completing the 3rd course fired all three rules at once: course-set badge,
  milestone badge, and the learning-path cert; enrollment stamped
  `completedAt`.
- **Idempotency is schema-enforced**: `@@unique([userId, badgeRuleId])` and
  `@@unique([userId, certRuleId])` on Award make double-awarding impossible
  even if the engine re-runs; re-evaluation after more completions awards
  nothing new.
- `@@unique([userId, courseId])` on Attempt = upsert per commit (matches the
  spike-01 player flow); full `cmiJson` kept for audit, hot columns
  (completionStatus, successStatus, scoreScaled, totalTimeSec) extracted for
  queries.

## Notes

- One Attempt row per user × course (latest state). If per-attempt history
  is ever needed, add an AttemptHistory append table; rules only care about
  latest state.
- Rule payloads (course sets) are JSON strings in the spike; in postgres use
  `Json` columns or a proper join table.
- BadgeRule carries the badging-service params (role/tier/optional title);
  CertRule inherits `pathName` from its LearningPath title (spike 05).

## Recommendation

Adopt schema as-is with provider=postgresql, `Json` types where noted, and
run `evaluateRules(userId)` inside the SCORM commit handler whenever an
attempt transitions to completed.
