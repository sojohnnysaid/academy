"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

const PAGE_SIZE = 12;

export type ReportRow = {
  id: string;
  href: string;
  title: string;
  subtitle?: string;
  // right-aligned stat chips, e.g. "82% completion"
  stats: string[];
  // hidden search haystack additions (tags, email, etc.)
  keywords?: string;
  // 0–100 bar under the row, null hides it
  bar?: number | null;
};

// Searchable, paginated list used by every report tab so navigation stays
// manageable as content grows.
export function ReportList({
  rows,
  placeholder = "Search…",
  emptyText = "Nothing to show yet.",
}: {
  rows: ReportRow[];
  placeholder?: string;
  emptyText?: string;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.title} ${r.subtitle ?? ""} ${r.keywords ?? ""}`.toLowerCase().includes(q),
    );
  }, [rows, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const clamped = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(clamped * PAGE_SIZE, (clamped + 1) * PAGE_SIZE);

  return (
    <div>
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setPage(0);
        }}
        placeholder={placeholder}
        className="w-80 rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-sm"
      />

      <div className="mt-3 grid gap-2">
        {pageRows.map((r) => (
          <Link
            key={r.id}
            href={r.href}
            className="rounded-[12px] border border-line bg-card px-4 py-2.5 transition-colors hover:bg-hoverbg"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{r.title}</span>
                {r.subtitle && <span className="ml-2 text-xs text-ink-muted">{r.subtitle}</span>}
              </span>
              <span className="flex shrink-0 flex-wrap gap-1.5">
                {r.stats.map((s) => (
                  <span key={s} className="rounded-full bg-muted px-2 py-0.5 text-xs text-ink-secondary">
                    {s}
                  </span>
                ))}
              </span>
            </div>
            {r.bar != null && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-[var(--theme-link)]"
                  style={{ width: `${Math.max(0, Math.min(100, r.bar))}%` }}
                />
              </div>
            )}
          </Link>
        ))}
        {filtered.length === 0 && <p className="text-sm text-ink-muted">{emptyText}</p>}
      </div>

      {pageCount > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-ink-muted">
            {filtered.length} {filtered.length === 1 ? "result" : "results"} · page {clamped + 1} of{" "}
            {pageCount}
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              disabled={clamped === 0}
              onClick={() => setPage(clamped - 1)}
              className="rounded-full border border-line-strong px-4 py-1.5 transition-colors hover:bg-hoverbg disabled:opacity-40"
            >
              ← Previous
            </button>
            <button
              type="button"
              disabled={clamped >= pageCount - 1}
              onClick={() => setPage(clamped + 1)}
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
