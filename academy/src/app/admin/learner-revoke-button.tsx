"use client";

import { useState, useTransition } from "react";
import { revokeLearnerItems } from "./actions";
import { Modal } from "./modal";

export type LearnerAttempt = {
  id: string;
  courseTitle: string;
  completionStatus: string;
};
export type LearnerAward = {
  id: string;
  kind: string; // badge | cert
  label: string;
};
export type LearnerEnrollment = {
  id: string;
  pathTitle: string;
  completed: boolean;
};

function GroupHeader({ label, allSelected, onToggleAll, disabled }: {
  label: string;
  allSelected: boolean;
  onToggleAll: () => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
      <button
        type="button"
        onClick={onToggleAll}
        disabled={disabled}
        className="text-xs text-accent hover:underline disabled:opacity-40"
      >
        {allSelected ? "Deselect all" : "Select all"}
      </button>
    </div>
  );
}

export function LearnerRevokeButton({ userId, userLabel, attempts, awards, enrollments }: {
  userId: string;
  userLabel: string;
  attempts: LearnerAttempt[];
  awards: LearnerAward[];
  enrollments: LearnerEnrollment[];
}) {
  const [open, setOpen] = useState(false);
  const [selAttempts, setSelAttempts] = useState<Set<string>>(new Set());
  const [selAwards, setSelAwards] = useState<Set<string>>(new Set());
  const [selEnrollments, setSelEnrollments] = useState<Set<string>>(new Set());
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  const badges = awards.filter((a) => a.kind === "badge");
  const certs = awards.filter((a) => a.kind === "cert");
  const total = selAttempts.size + selAwards.size + selEnrollments.size;

  function toggle(set: Set<string>, id: string, apply: (s: Set<string>) => void) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    apply(next);
  }

  function toggleAll(ids: string[], set: Set<string>, apply: (s: Set<string>) => void) {
    const allIn = ids.every((id) => set.has(id));
    const next = new Set(set);
    for (const id of ids) {
      if (allIn) next.delete(id);
      else next.add(id);
    }
    apply(next);
  }

  function close() {
    setOpen(false);
    setSelAttempts(new Set());
    setSelAwards(new Set());
    setSelEnrollments(new Set());
    setError(false);
  }

  function run() {
    setError(false);
    startTransition(async () => {
      try {
        await revokeLearnerItems(
          userId,
          [...selAttempts],
          [...selAwards],
          [...selEnrollments],
        );
        close();
      } catch {
        setError(true);
      }
    });
  }

  const awardGroup = (label: string, items: LearnerAward[]) =>
    items.length > 0 && (
      <div className="grid min-w-0 gap-1">
        <GroupHeader
          label={label}
          allSelected={items.every((a) => selAwards.has(a.id))}
          onToggleAll={() => toggleAll(items.map((a) => a.id), selAwards, setSelAwards)}
          disabled={pending}
        />
        {items.map((a) => (
          <label key={a.id} className="flex min-w-0 cursor-pointer items-center gap-2 rounded-[8px] px-2 py-1 text-sm transition-colors hover:bg-hoverbg">
            <input
              type="checkbox"
              className="shrink-0"
              checked={selAwards.has(a.id)}
              onChange={() => toggle(selAwards, a.id, setSelAwards)}
            />
            <span className="min-w-0 truncate">{a.label}</span>
          </label>
        ))}
      </div>
    );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-line-strong px-3 py-1 text-xs transition-colors hover:bg-hoverbg"
      >
        Revoke…
      </button>

      {open && (
        <Modal title={`Revoke items — ${userLabel}`} onClose={pending ? () => {} : close} wide>
          {attempts.length === 0 && awards.length === 0 && enrollments.length === 0 ? (
            <p className="text-sm text-ink-muted">
              Nothing to revoke — this learner has no course progress, awards, or
              enrollments.
            </p>
          ) : (
            <div className="grid min-w-0 gap-4">
              <p className="text-sm text-ink-secondary">
                Select course progress and credentials to remove. Deleting course
                progress lets the learner take the course again from scratch;
                revoking a badge or certificate without deleting the underlying
                completions means rules may re-award it on the next evaluation.
              </p>

              {attempts.length > 0 && (
                <div className="grid min-w-0 gap-1">
                  <GroupHeader
                    label="Course progress"
                    allSelected={attempts.every((a) => selAttempts.has(a.id))}
                    onToggleAll={() =>
                      toggleAll(attempts.map((a) => a.id), selAttempts, setSelAttempts)
                    }
                    disabled={pending}
                  />
                  {attempts.map((a) => (
                    <label key={a.id} className="flex min-w-0 cursor-pointer items-center gap-2 rounded-[8px] px-2 py-1 text-sm transition-colors hover:bg-hoverbg">
                      <input
                        type="checkbox"
                        className="shrink-0"
                        checked={selAttempts.has(a.id)}
                        onChange={() => toggle(selAttempts, a.id, setSelAttempts)}
                      />
                      <span className="min-w-0 truncate">{a.courseTitle}</span>
                      <span className="ml-auto shrink-0 text-xs text-ink-muted">{a.completionStatus}</span>
                    </label>
                  ))}
                </div>
              )}

              {enrollments.length > 0 && (
                <div className="grid min-w-0 gap-1">
                  <GroupHeader
                    label="Path enrollments"
                    allSelected={enrollments.every((e) => selEnrollments.has(e.id))}
                    onToggleAll={() =>
                      toggleAll(enrollments.map((e) => e.id), selEnrollments, setSelEnrollments)
                    }
                    disabled={pending}
                  />
                  {enrollments.map((e) => (
                    <label key={e.id} className="flex min-w-0 cursor-pointer items-center gap-2 rounded-[8px] px-2 py-1 text-sm transition-colors hover:bg-hoverbg">
                      <input
                        type="checkbox"
                        className="shrink-0"
                        checked={selEnrollments.has(e.id)}
                        onChange={() => toggle(selEnrollments, e.id, setSelEnrollments)}
                      />
                      <span className="min-w-0 truncate">{e.pathTitle}</span>
                      <span className="ml-auto shrink-0 text-xs text-ink-muted">
                        {e.completed ? "completed" : "in progress"}
                      </span>
                    </label>
                  ))}
                </div>
              )}

              {awardGroup("Badges", badges)}
              {awardGroup("Certificates", certs)}

              {error && (
                <p className="rounded-[8px] bg-[var(--theme-error-background)] px-3 py-2 text-sm text-[var(--theme-error-foreground)]">
                  Revoke failed — check the server logs and try again.
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  onClick={close}
                  disabled={pending}
                  className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={run}
                  disabled={pending || total === 0}
                  className="h-[34px] rounded-full bg-[var(--theme-error-foreground)] px-4 text-sm font-medium text-white transition-colors hover:opacity-90 disabled:opacity-50"
                >
                  {pending
                    ? "Revoking…"
                    : `Revoke ${total || ""} ${total === 1 ? "item" : "items"}`.replace("  ", " ")}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
