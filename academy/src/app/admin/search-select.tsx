"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type SelectOption = { id: string; label: string; hint?: string };

// Form-compatible searchable dropdown (combobox) for long option lists.
// Submits the selected id via a hidden input under `name`, so it drops into
// existing server-action forms in place of a native <select>.
export function SearchSelect({
  name,
  options,
  placeholder = "Search…",
  defaultValue,
  required,
  widthClass = "w-64",
}: {
  name: string;
  options: SelectOption[];
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  widthClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SelectOption | null>(
    options.find((o) => o.id === defaultValue) ?? null,
  );
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q),
    );
  }, [options, query]);

  return (
    <div ref={rootRef} className={`relative ${widthClass}`}>
      <input type="hidden" name={name} value={selected?.id ?? ""} required={required} />
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-left text-sm"
      >
        <span className={selected ? "truncate" : "truncate text-ink-muted"}>
          {selected?.label ?? placeholder}
        </span>
        <svg width="12" height="12" viewBox="0 0 12 12" className="shrink-0 text-ink-muted" aria-hidden>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 top-[calc(100%+4px)] z-40 w-full min-w-56 rounded-[12px] border border-line bg-card shadow-lg">
          <div className="border-b border-line p-2">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type to filter…"
              className="w-full rounded-[8px] border border-line bg-transparent px-2 py-1 text-sm outline-none placeholder:text-ink-muted"
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (filtered.length > 0) {
                    setSelected(filtered[0]);
                    setOpen(false);
                    setQuery("");
                  }
                }
              }}
            />
          </div>
          <ul role="listbox" className="max-h-56 overflow-y-auto p-1">
            {filtered.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.id === selected?.id}
                  onClick={() => {
                    setSelected(o);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={`flex w-full items-baseline justify-between gap-2 rounded-[8px] px-2 py-1.5 text-left text-sm transition-colors hover:bg-hoverbg ${
                    o.id === selected?.id ? "bg-[var(--theme-selected)]" : ""
                  }`}
                >
                  <span className="truncate">{o.label}</span>
                  {o.hint && <span className="shrink-0 text-xs text-ink-muted">{o.hint}</span>}
                </button>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="px-2 py-2 text-sm text-ink-muted">No matches</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
