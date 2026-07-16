"use client";

import { useActionState } from "react";
import { generateCourse, type GenerateCourseState } from "./actions";

export function CourseGenerator({ bare = false }: { bare?: boolean }) {
  const [state, action, pending] = useActionState<GenerateCourseState, FormData>(
    generateCourse,
    null,
  );

  return (
    <div className={bare ? "" : "rounded-[16px] border border-line-strong p-6"}>
      {!bare && (
        <>
          <h2 className="text-sm font-semibold">Generate a course with AI</h2>
          <p className="mt-1 text-sm text-ink-muted">
            A Agentic agent researches internal knowledge and builds a SCORM package
            automatically.
          </p>
        </>
      )}
      <form action={action} className={`flex flex-wrap items-end gap-3 ${bare ? "" : "mt-4"}`}>
        <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm">
          Topic
          <input
            name="topic"
            required
            placeholder="e.g. Agentic SSO setup and troubleshooting"
            className="rounded-[8px] border border-line-strong px-3 py-2"
          />
        </label>
        <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm">
          Audience
          <input
            name="audience"
            required
            placeholder="e.g. new Solutions Architects"
            className="rounded-[8px] border border-line-strong px-3 py-2"
          />
        </label>
        <label className="flex w-28 flex-col gap-1 text-sm">
          Sections
          <input
            name="sections"
            type="number"
            min={1}
            max={8}
            defaultValue={4}
            className="rounded-[8px] border border-line-strong px-3 py-2"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-[8px] bg-accent px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Generating…" : "Generate course"}
        </button>
      </form>
      {state?.error && (
        <p className="mt-3 rounded-[8px] bg-[var(--theme-error-background)] px-4 py-2 text-sm text-[var(--theme-error-foreground)]">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p className="mt-3 rounded-[8px] bg-muted px-4 py-2 text-sm">
          Created <strong>{state.courseTitle}</strong>
          {state.usedMock &&
            " — using placeholder content (set COURSE_AGENT_TOKEN and COURSE_AGENT_ID to use the Agentic agent)"}
          .
        </p>
      )}
    </div>
  );
}
