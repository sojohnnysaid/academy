"use client";

import { useEffect, useState } from "react";

export type BadgeItem = {
  id: string;
  kind: "badge";
  name: string;
  embedUrl: string; // posed (tilted, shine visible) for the gallery tile
  zoomEmbedUrl: string; // unposed, fully interactive for the lightbox
  credentialId: string;
  awardedAt: string;
  tier: string | null;
  reason: string | null;
};

export type CertItem = {
  id: string;
  kind: "cert";
  name: string;
  imageUrl: string;
  credentialId: string;
  awardedAt: string;
  tier: string | null;
  reason: string | null;
};

export type AwardItem = BadgeItem | CertItem;

const tierStyles: Record<string, string> = {
  foundations: "bg-[#a9714b]/15 text-[#a9714b]",
  practitioner: "bg-[#8a9199]/20 text-[#6b7280]",
  professional: "bg-[#d4a017]/15 text-[#b8860b]",
  expert: "bg-[#7b8794]/20 text-ink",
};

function TierPill({ tier }: { tier: string | null }) {
  if (!tier) return null;
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
        tierStyles[tier.toLowerCase()] ?? "bg-muted text-ink-secondary"
      }`}
    >
      {tier}
    </span>
  );
}

function Lightbox({ item, onClose }: { item: AwardItem; onClose: () => void }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div
      className="award-lightbox fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/70 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        className="award-lightbox-card w-full max-w-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {item.kind === "badge" ? (
          <iframe
            src={item.zoomEmbedUrl}
            title={item.name}
            className="h-[min(72vh,640px)] w-full rounded-[20px] border-0 bg-transparent"
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={item.imageUrl}
            alt={item.name}
            className="max-h-[72vh] w-full rounded-[20px] object-contain shadow-2xl"
          />
        )}
      </div>
      <div className="text-center text-white" onClick={(e) => e.stopPropagation()}>
        <p className="text-lg font-semibold">{item.name}</p>
        {item.reason && <p className="mt-0.5 text-sm text-white/70">{item.reason}</p>}
        <p className="mt-1 text-xs text-white/50">
          {item.credentialId} · awarded {item.awardedAt}
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-5 right-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

export function AwardsGallery({ items }: { items: AwardItem[] }) {
  const [zoomed, setZoomed] = useState<AwardItem | null>(null);

  if (items.length === 0) {
    return (
      <p className="mt-3 text-sm text-ink-muted">
        Nothing earned yet — finish courses and paths to collect badges and certificates.
      </p>
    );
  }

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setZoomed(item)}
            title="Click to enlarge"
            className="award-tile group relative text-left"
          >
            <div className="relative aspect-square w-full">
              {/* soft light glow behind the card */}
              <span
                aria-hidden
                className="absolute inset-[6%] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.28)_0%,rgba(255,255,255,0.1)_45%,transparent_72%)] blur-xl transition-opacity duration-300 group-hover:opacity-100 opacity-80"
              />
              {item.kind === "badge" ? (
                <>
                  <iframe
                    src={item.embedUrl}
                    title={item.name}
                    tabIndex={-1}
                    className="relative h-full w-full border-0 bg-transparent"
                    style={{ backgroundColor: "transparent", colorScheme: "light dark" }}
                  />
                  {/* iframe swallows clicks; this layer keeps the tile clickable */}
                  <span className="absolute inset-0" aria-hidden />
                </>
              ) : (
                /* Certificates get the tilt in-page (no holo iframe) */
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  className="h-full w-full object-contain transition-transform duration-300 [transform:perspective(700px)_rotateX(8deg)_rotateY(-6deg)] group-hover:[transform:perspective(700px)_rotateX(0deg)_rotateY(0deg)_scale(1.03)]"
                />
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{item.name}</p>
              <TierPill tier={item.tier} />
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">{item.awardedAt}</p>
          </button>
        ))}
      </div>

      {zoomed && <Lightbox item={zoomed} onClose={() => setZoomed(null)} />}
    </>
  );
}
