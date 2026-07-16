"use client";

import { useState, useTransition } from "react";

// Small destructive-action button with a Agentic-style confirmation modal.
// The server action is passed bound to the entity's id.
export function DeleteButton({
  action,
  entityLabel,
  title,
  description,
  consequences,
  buttonLabel = "Delete",
  verb = "delete",
}: {
  action: () => Promise<void>;
  entityLabel: string; // e.g. `course "Day 0 Onboarding"`
  title: string; // modal heading
  description: string;
  consequences: string[];
  buttonLabel?: string; // trigger + confirm button text
  verb?: string; // "You're about to {verb} {entityLabel}."
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  function run() {
    setError(false);
    startTransition(async () => {
      try {
        await action();
        setOpen(false);
      } catch {
        setError(true);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-line-strong px-3 py-1 text-xs text-[var(--theme-error-foreground)] transition-colors hover:bg-[var(--theme-error-background)]"
      >
        {buttonLabel}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={pending ? undefined : () => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-[16px] border border-line bg-card p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold">{title}</h3>
            <p className="mt-2 text-sm text-ink-secondary">
              You&apos;re about to {verb} {entityLabel}. {description}
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-secondary">
              {consequences.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            {error && (
              <p className="mt-3 rounded-[8px] bg-[var(--theme-error-background)] px-3 py-2 text-sm text-[var(--theme-error-foreground)]">
                Delete failed — check the server logs and try again.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setOpen(false)}
                disabled={pending}
                className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={run}
                disabled={pending}
                className="h-[34px] rounded-full bg-[var(--theme-error-foreground)] px-4 text-sm font-medium text-white transition-colors hover:opacity-90 disabled:opacity-50"
              >
                {pending ? "Working…" : buttonLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
