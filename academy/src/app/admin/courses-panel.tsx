"use client";

import { useMemo, useState, useTransition } from "react";
import { deleteCourse, updateCourseTags, updateCourseCompletionRule } from "./actions";
import { DeleteButton } from "./delete-button";
import { Modal } from "./modal";
import { StatusPill, FreshnessDot } from "./governance-badges";
import {
  GovernanceButton,
  type GovernanceView,
  type OwnApproverRow,
  type TeamOption,
  type UserOption,
} from "./governance-editor";

const PAGE_SIZE = 10;

export type CourseRow = {
  id: string;
  title: string;
  schema: string | null;
  tags: string[];
  attempts: number;
  pathCount: number;
  status: string;
  freshness: string | null;
  freshnessNote: string | null;
  completionPercentEnabled: boolean;
  completionPercent: number;
  governance: { view: GovernanceView; ownRows: OwnApproverRow[] } | null;
};

function TagsSection({ course, allTags }: { course: CourseRow; allTags: string[] }) {
  const [value, setValue] = useState(course.tags.join(", "));
  const [pending, startTransition] = useTransition();
  const dirty = value !== course.tags.join(", ");

  return (
    <div>
      <h4 className="text-sm font-semibold">Tags</h4>
      <p className="mt-0.5 text-xs text-ink-muted">
        Comma-separated labels used for filtering, e.g. onboarding, support.
      </p>
      <div className="mt-2 flex items-center gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="onboarding, support"
          list={`tags-${course.id}`}
          className="flex-1 rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-sm"
        />
        <datalist id={`tags-${course.id}`}>
          {allTags.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <button
          type="button"
          disabled={pending || !dirty}
          onClick={() =>
            startTransition(async () => {
              await updateCourseTags(course.id, value.split(","));
            })
          }
          className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

function CompletionRuleSection({ course }: { course: CourseRow }) {
  const [enabled, setEnabled] = useState(course.completionPercentEnabled);
  const [percent, setPercent] = useState(course.completionPercent);
  const [pending, startTransition] = useTransition();
  const dirty =
    enabled !== course.completionPercentEnabled || percent !== course.completionPercent;

  return (
    <div>
      <h4 className="text-sm font-semibold">Completion rule</h4>
      <p className="mt-0.5 text-xs text-ink-muted">
        When enabled, the course counts as completed once progress reaches this percent —
        even if the package never reports “completed”.
      </p>
      <div className="mt-2 flex items-center gap-2 text-sm">
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          Complete at
        </label>
        <input
          type="number"
          min={1}
          max={100}
          value={percent}
          disabled={!enabled}
          onChange={(e) => setPercent(Number(e.target.value))}
          className="w-20 rounded-[12px] border border-line-strong bg-card px-2 py-1 disabled:opacity-40"
        />
        <span className={enabled ? "" : "opacity-40"}>%</span>
        <button
          type="button"
          disabled={pending || !dirty || (enabled && (percent < 1 || percent > 100))}
          onClick={() =>
            startTransition(async () => {
              await updateCourseCompletionRule(course.id, enabled, percent);
            })
          }
          className="ml-auto rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

function ManageCourseButton({
  course,
  allTags,
  teams,
  users,
}: {
  course: CourseRow;
  allTags: string[];
  teams: TeamOption[];
  users: UserOption[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-line-strong px-3 py-1 text-xs transition-colors hover:bg-hoverbg"
      >
        Manage
      </button>

      {open && (
        <Modal title={course.title} onClose={() => setOpen(false)} wide>
          <div className="flex flex-col gap-5">
            <TagsSection course={course} allTags={allTags} />
            <hr className="border-line" />
            <CompletionRuleSection course={course} />
            <hr className="border-line" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold">Governance</h4>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Team, status, freshness, and approvers.
                </p>
              </div>
              {course.governance && (
                <GovernanceButton
                  entity="course"
                  id={course.id}
                  title={course.title}
                  view={course.governance.view}
                  teams={teams}
                  users={users}
                  ownRows={course.governance.ownRows}
                />
              )}
            </div>
            <hr className="border-line" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-[var(--theme-error-foreground)]">
                  Danger zone
                </h4>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Deleting removes learner progress and package files permanently.
                </p>
              </div>
              <DeleteButton
                action={deleteCourse.bind(null, course.id)}
                entityLabel={`the course “${course.title}”`}
                title="Delete this course?"
                description="This cannot be undone."
                consequences={[
                  `All learner progress for this course is deleted (${course.attempts} ${course.attempts === 1 ? "attempt" : "attempts"}).`,
                  "It is removed from every learning path and from badge-rule course lists.",
                  "The uploaded SCORM package files are deleted from storage.",
                  "Badges and certificates already awarded are kept.",
                ]}
              />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export function CoursesPanel({
  courses,
  teams,
  users,
}: {
  courses: CourseRow[];
  teams: TeamOption[];
  users: UserOption[];
}) {
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const allTags = useMemo(
    () => [...new Set(courses.flatMap((c) => c.tags))].sort(),
    [courses],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return courses.filter((c) => {
      if (activeTag && !c.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [courses, query, activeTag]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const clampedPage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(clampedPage * PAGE_SIZE, (clampedPage + 1) * PAGE_SIZE);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          placeholder="Search courses by title or tag…"
          className="w-80 rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-sm"
        />
        {allTags.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setActiveTag(activeTag === t ? null : t);
              setPage(0);
            }}
            className={`flex h-7 items-center rounded-[12px] px-3 text-xs transition-colors ${
              activeTag === t
                ? "bg-[var(--theme-selected)] font-medium text-ink"
                : "bg-muted text-ink-secondary hover:bg-hoverbg"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-2">
        {pageRows.map((c) => (
          <div
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line bg-card px-4 py-2.5 text-sm"
          >
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{c.title}</span>
                <StatusPill status={c.status} />
                <FreshnessDot freshness={c.freshness} note={c.freshnessNote} />
                {c.governance?.view.teamName && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-ink-secondary">
                    {c.governance.view.teamName}
                  </span>
                )}
                {c.completionPercentEnabled && (
                  <span
                    className="rounded-full bg-muted px-2 py-0.5 text-xs text-ink-secondary"
                    title="Completion rule: counts as completed at this progress"
                  >
                    ≥{c.completionPercent}%
                  </span>
                )}
                {c.tags.map((t) => (
                  <span key={t} className="rounded-full bg-muted px-2 py-0.5 text-xs text-ink-secondary">
                    {t}
                  </span>
                ))}
              </span>
              <span className="mt-0.5 block text-xs text-ink-muted">
                {c.schema} · {c.attempts} {c.attempts === 1 ? "attempt" : "attempts"}
                {c.pathCount > 0 && ` · in ${c.pathCount} ${c.pathCount === 1 ? "path" : "paths"}`}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-3">
              <a className="text-accent hover:underline" href={`/player/${c.id}`}>
                Preview →
              </a>
              <ManageCourseButton course={c} allTags={allTags} teams={teams} users={users} />
            </span>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-sm text-ink-muted">
            {courses.length === 0
              ? "No courses yet — upload a SCORM package above."
              : "No courses match your search."}
          </p>
        )}
      </div>

      {pageCount > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-ink-muted">
            {filtered.length} {filtered.length === 1 ? "course" : "courses"} · page{" "}
            {clampedPage + 1} of {pageCount}
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              disabled={clampedPage === 0}
              onClick={() => setPage(clampedPage - 1)}
              className="rounded-full border border-line-strong px-4 py-1.5 transition-colors hover:bg-hoverbg disabled:opacity-40"
            >
              ← Previous
            </button>
            <button
              type="button"
              disabled={clampedPage >= pageCount - 1}
              onClick={() => setPage(clampedPage + 1)}
              className="rounded-full border border-line-strong px-4 py-1.5 transition-colors hover:bg-hoverbg disabled:opacity-40"
            >
              Next →
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
