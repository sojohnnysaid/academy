"use client";

import { revokeAward } from "./actions";

export function RevokeAwardButton({ awardId, label }: { awardId: string; label: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        if (confirm(`Revoke "${label}"? The learner loses this credential immediately; it can be re-granted or re-earned later.`)) {
          revokeAward(awardId);
        }
      }}
      className="rounded-full border border-line-strong px-3 py-1 text-xs text-[var(--theme-error-foreground)] transition-colors hover:bg-hoverbg"
    >
      Revoke
    </button>
  );
}
