"use client";

// Course-completion celebration. Choreography (Playful archetype):
// backdrop fades (300ms) → card pops in with ease-out-back → confetti burst
// + medallion pop with rotation settle → title/label rise in staggered →
// Continue fades up last. Everything collapses to a simple fade under
// prefers-reduced-motion.
export type RewardInfo = {
  kind: string; // badge | cert
  label: string;
  role: string;
  tier: string;
  credentialId: string;
};

const CONFETTI = [
  // deterministic pseudo-random burst: [x offset %, delay ms, hue, size px, drift deg]
  [-42, 0, 47, 8, -28], [-30, 60, 210, 6, -18], [-18, 30, 4, 7, -10],
  [-8, 90, 130, 6, -4], [4, 20, 275, 8, 6], [14, 70, 47, 6, 12],
  [26, 40, 210, 7, 20], [38, 100, 4, 6, 28], [46, 55, 130, 8, 34],
  [-36, 120, 275, 5, -24], [20, 130, 4, 5, 16], [0, 110, 210, 5, 0],
] as const;

function Medallion({ kind }: { kind: string }) {
  return (
    <div className="reward-medallion relative mx-auto flex h-28 w-28 items-center justify-center">
      {/* ambient glow */}
      <span className="reward-glow absolute inset-0 rounded-full" aria-hidden />
      <svg viewBox="0 0 96 96" className="relative h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="rw-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f6d365" />
            <stop offset="100%" stopColor="#c9902a" />
          </linearGradient>
        </defs>
        {/* ribbon tails */}
        <path d="M36 66 30 88l10-6 8 6 4-14" fill="#3d6df2" opacity="0.9" />
        <path d="M60 66l6 22-10-6-8 6-4-14" fill="#2f55c4" opacity="0.9" />
        <circle cx="48" cy="42" r="30" fill="url(#rw-ring)" />
        <circle cx="48" cy="42" r="23" fill="var(--theme-background, #fff)" />
        {kind === "cert" ? (
          <path
            d="M36 34h24M36 42h24M36 50h14"
            stroke="#c9902a" strokeWidth="3" strokeLinecap="round" fill="none"
          />
        ) : (
          <path
            d="M48 28l4.4 8.9 9.8 1.4-7.1 6.9 1.7 9.8L48 50.4 39.2 55l1.7-9.8-7.1-6.9 9.8-1.4L48 28z"
            fill="#c9902a"
          />
        )}
      </svg>
    </div>
  );
}

export function RewardModal({ rewards, onContinue }: {
  rewards: RewardInfo[];
  onContinue: () => void;
}) {
  const hero = rewards[0];
  const extras = rewards.slice(1);

  return (
    <div className="reward-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Reward unlocked"
        className="reward-card relative w-full max-w-sm overflow-hidden rounded-[16px] border border-line bg-card p-8 text-center shadow-xl"
      >
        {/* confetti burst */}
        <div className="pointer-events-none absolute inset-x-0 top-24" aria-hidden>
          {CONFETTI.map(([x, delay, hue, size, drift], i) => (
            <span
              key={i}
              className="reward-confetti absolute left-1/2 top-0 rounded-[2px]"
              style={{
                width: size,
                height: size * 0.6,
                background: `hsl(${hue} 85% 60%)`,
                animationDelay: `${delay}ms`,
                // custom props consumed by the keyframes
                ["--cx" as string]: `${x * 3}px`,
                ["--cr" as string]: `${drift * 14}deg`,
              }}
            />
          ))}
        </div>

        <Medallion kind={hero.kind} />

        <p className="reward-rise mt-5 text-xs font-medium uppercase tracking-wide text-ink-muted" style={{ animationDelay: "350ms" }}>
          {hero.kind === "cert" ? "Certificate earned" : "Badge unlocked"}
        </p>
        <h2 className="reward-rise mt-1 text-xl font-bold tracking-tight" style={{ animationDelay: "430ms" }}>
          {hero.label}
        </h2>
        <p className="reward-rise mt-1 text-sm text-ink-secondary" style={{ animationDelay: "510ms" }}>
          {hero.role} · {hero.tier} · {hero.credentialId}
        </p>

        {extras.length > 0 && (
          <div className="reward-rise mt-4 rounded-[12px] bg-muted px-4 py-2 text-sm text-ink-secondary" style={{ animationDelay: "590ms" }}>
            Also unlocked:{" "}
            {extras.map((e) => e.label).join(", ")}
          </div>
        )}

        <div className="reward-rise mt-6" style={{ animationDelay: "700ms" }}>
          <button
            onClick={onContinue}
            className="h-[38px] w-full rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover"
          >
            Continue
          </button>
          <a href="/me" className="mt-3 inline-block text-xs text-ink-muted hover:text-ink hover:underline">
            View it on your trophy wall →
          </a>
        </div>
      </div>
    </div>
  );
}
