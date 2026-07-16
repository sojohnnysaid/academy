// Small status/freshness indicators shared by admin pages (server-safe).

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-muted text-ink-secondary",
  IN_REVIEW: "bg-[var(--theme-warning-background)] text-[var(--theme-warning-text)]",
  APPROVED: "bg-[var(--theme-success-background)] text-[var(--theme-success-foreground)]",
  DEPRECATED: "bg-[var(--theme-error-background)] text-[var(--theme-error-foreground)]",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "In review",
  APPROVED: "Approved",
  DEPRECATED: "Deprecated",
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
        STATUS_STYLES[status] ?? "bg-muted text-ink-secondary"
      }`}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

const FRESHNESS_COLORS: Record<string, string> = {
  GREEN: "#22c55e",
  YELLOW: "#eab308",
  RED: "#ef4444",
};

const FRESHNESS_LABELS: Record<string, string> = {
  GREEN: "Fresh",
  YELLOW: "Aging",
  RED: "Stale",
};

export function FreshnessDot({ freshness, note }: { freshness: string | null; note?: string | null }) {
  if (!freshness) {
    return <span className="text-xs text-ink-muted" title="No freshness rating yet">Unrated</span>;
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-ink-secondary"
      title={note ?? undefined}
    >
      <span
        className="inline-block h-2.5 w-2.5 rounded-full"
        style={{ background: FRESHNESS_COLORS[freshness] ?? "#9ca3af" }}
      />
      {FRESHNESS_LABELS[freshness] ?? freshness}
    </span>
  );
}
