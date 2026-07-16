// Dependency-free SVG charts for the reports dashboards. Server-safe (no
// hooks) so pages can render them directly from aggregated data.

export const PALETTE = ["#343ced", "#27ae60", "#e0a106", "#e02e2a", "#8b5cf6", "#0ea5e9"];

export type RadarSeries = {
  label: string;
  color: string;
  values: (number | null)[]; // 0–100 per axis; null renders at 0 with a hollow dot
};

export function RadarChart({
  axes,
  series,
  size = 260,
}: {
  axes: string[];
  series: RadarSeries[];
  size?: number;
}) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 34;
  const n = axes.length;
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const point = (i: number, v: number) => {
    const a = angle(i);
    const rr = (r * Math.max(0, Math.min(100, v))) / 100;
    return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)] as const;
  };

  const rings = [25, 50, 75, 100];

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img">
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={axes.map((_, i) => point(i, ring).join(",")).join(" ")}
          fill="none"
          stroke="var(--theme-border-light, #e5e7eb)"
          strokeWidth={ring === 100 ? 1.2 : 0.6}
        />
      ))}
      {axes.map((label, i) => {
        const [x, y] = point(i, 100);
        const [lx, ly] = point(i, 122);
        return (
          <g key={label}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--theme-border-light, #e5e7eb)" strokeWidth={0.6} />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-[var(--theme-text-secondary,#6b7280)]"
              fontSize={10}
            >
              {label}
            </text>
          </g>
        );
      })}
      {series.map((s) => (
        <g key={s.label}>
          <polygon
            points={s.values.map((v, i) => point(i, v ?? 0).join(",")).join(" ")}
            fill={s.color}
            fillOpacity={0.14}
            stroke={s.color}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          {s.values.map((v, i) => {
            const [x, y] = point(i, v ?? 0);
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={2.6}
                fill={v == null ? "var(--theme-background, #fff)" : s.color}
                stroke={s.color}
                strokeWidth={1.2}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-[16px] border border-line bg-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

// Horizontal bar list, e.g. completion per course. Values 0–100.
export function BarList({
  items,
  color = "var(--theme-link, #2563eb)",
}: {
  items: { label: string; value: number | null; detail?: string; href?: string }[];
  color?: string;
}) {
  return (
    <div className="space-y-2">
      {items.map((it) => (
        <div key={it.label} className="text-sm">
          <div className="flex items-baseline justify-between gap-2">
            {it.href ? (
              <a href={it.href} className="truncate text-accent hover:underline">
                {it.label}
              </a>
            ) : (
              <span className="truncate">{it.label}</span>
            )}
            <span className="shrink-0 text-xs text-ink-muted">
              {it.detail ?? (it.value != null ? `${it.value}%` : "—")}
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.max(0, Math.min(100, it.value ?? 0))}%`, background: color }}
            />
          </div>
        </div>
      ))}
      {items.length === 0 && <p className="text-xs text-ink-muted">No data yet.</p>}
    </div>
  );
}

// Donut showing a distribution, e.g. status or freshness mix.
export function Donut({
  segments,
  size = 120,
  centerLabel,
}: {
  segments: { label: string; value: number; color: string }[];
  size?: number;
  centerLabel?: string;
}) {
  const total = segments.reduce((n, s) => n + s.value, 0);
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex items-center gap-4">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--theme-border-light, #e5e7eb)"
          strokeWidth={12}
        />
        {total > 0 &&
          segments.map((s) => {
            const frac = s.value / total;
            const el = (
              <circle
                key={s.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={12}
                strokeDasharray={`${frac * c} ${c}`}
                strokeDashoffset={-offset * c}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += frac;
            return el;
          })}
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={16}
          fontWeight={700}
          className="fill-[var(--theme-text-primary,#111)]"
        >
          {centerLabel ?? total}
        </text>
      </svg>
      <div className="space-y-1 text-xs text-ink-secondary">
        {segments.map((s) => (
          <div key={s.label} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            {s.label} · {s.value}
          </div>
        ))}
      </div>
    </div>
  );
}
