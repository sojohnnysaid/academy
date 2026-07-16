"use client";

import { useState, useTransition } from "react";
import { reevaluateAllRules } from "./actions";

type Result = { users: number; badges: number; certs: number };

export function ReevaluateButton() {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  function run() {
    setError(false);
    startTransition(async () => {
      try {
        setResult(await reevaluateAllRules());
      } catch {
        setError(true);
      }
    });
  }

  function close() {
    setOpen(false);
    setResult(null);
    setError(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg"
      >
        Re-evaluate rules now
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={pending ? undefined : close}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-[16px] border border-line bg-card p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {result ? (
              <>
                <h3 className="text-lg font-semibold">Re-evaluation complete</h3>
                <p className="mt-2 text-sm text-ink-secondary">
                  Checked {result.users} {result.users === 1 ? "learner" : "learners"}.{" "}
                  {result.badges + result.certs === 0
                    ? "No new awards were due — everyone already has what they qualify for."
                    : `Minted ${result.badges} new ${result.badges === 1 ? "badge" : "badges"} and ${result.certs} new ${result.certs === 1 ? "certificate" : "certificates"}.`}
                </p>
                <div className="mt-5 flex justify-end">
                  <button onClick={close} className="h-[34px] rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover">
                    Done
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-lg font-semibold">Re-evaluate all rules?</h3>
                <p className="mt-2 text-sm text-ink-secondary">
                  This checks every learner against the current badge and certificate
                  rules and immediately mints any awards they now qualify for — useful
                  after editing a rule to be less strict.
                </p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-secondary">
                  <li>Only <span className="font-medium text-ink">new</span> awards are created; nothing is revoked or duplicated.</li>
                  <li>Awards are permanent — learners will see them on their trophy wall right away.</li>
                </ul>
                {error && (
                  <p className="mt-3 rounded-[8px] bg-[var(--theme-error-background)] px-3 py-2 text-sm text-[var(--theme-error-foreground)]">
                    Re-evaluation failed — check the server logs and try again.
                  </p>
                )}
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    onClick={close}
                    disabled={pending}
                    className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={run}
                    disabled={pending}
                    className="h-[34px] rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-50"
                  >
                    {pending ? "Re-evaluating…" : "Re-evaluate now"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
