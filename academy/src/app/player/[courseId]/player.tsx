"use client";

// SCORM 2004 player (spike 01): mounts scorm-again as window.API_1484_11,
// autocommits to /api/scorm/commit, redirects to results on Terminate.
//
// Multi-SCO courses additionally use scorm-again's sequencing engine: the
// manifest item tree becomes the activity tree, content-driven nav requests
// (adl.nav.request) surface as Sequence* events, and an outline sidebar plus
// Previous/Next buttons provide LMS-side navigation. One CMI dataset is kept
// per SCO; the API is remounted per SCO as the scorm-again docs require.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Scorm2004API } from "scorm-again";
import { RewardModal, type RewardInfo } from "./reward-modal";

declare global {
  interface Window {
    API_1484_11?: Scorm2004API;
  }
}

export type Sco = { id: string; title: string; href: string };
type CmiMap = Record<string, Record<string, unknown>>;

export function Player({
  courseId,
  title,
  packageBase,
  scos,
  savedCmi,
  savedScoCmi,
  savedCurrentScoId,
}: {
  courseId: string;
  title: string;
  packageBase: string;
  scos: Sco[];
  savedCmi: Record<string, unknown> | null;
  savedScoCmi: CmiMap | null;
  savedCurrentScoId: string | null;
}) {
  const router = useRouter();
  const multi = scos.length > 1;

  const scoCmiRef = useRef<CmiMap>(savedScoCmi ?? {});
  // Completion per SCO, mirrored into state so the outline re-renders on save.
  const [progress, setProgress] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const [id, cmi] of Object.entries(savedScoCmi ?? {})) {
      initial[id] = (cmi.completion_status as string) ?? "not attempted";
    }
    return initial;
  });
  const scoStatus = useCallback(
    (id: string) => progress[id] ?? "not attempted",
    [progress],
  );

  const initialSco = () => {
    if (!multi) return scos[0] ?? null;
    const saved = scos.find((s) => s.id === savedCurrentScoId);
    if (saved) return saved;
    return scos.find(
      (s) =>
        ((savedScoCmi?.[s.id]?.completion_status as string) ?? "") !== "completed",
    ) ?? scos[0];
  };

  const [currentSco, setCurrentSco] = useState<Sco | null>(initialSco);
  const [ready, setReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(true);
  // Awards minted by the last commit; non-null shows the celebration modal.
  // If a redirect was due (Terminate), it's deferred until Continue.
  const [rewards, setRewards] = useState<RewardInfo[] | null>(null);
  const pendingRedirectRef = useRef<string | null>(null);
  const apiRef = useRef<Scorm2004API | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const currentScoRef = useRef<Sco | null>(currentSco);
  useEffect(() => {
    currentScoRef.current = currentSco;
  }, [currentSco]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current?.requestFullscreen();
  }

  // Forced-order friendly gating for LMS-side choice: any visited/completed
  // SCO, or the first not-yet-completed one, is selectable.
  const maxReachableIndex = useCallback(() => {
    let last = -1;
    for (let i = 0; i < scos.length; i++) {
      if (scoStatus(scos[i].id) === "completed") last = i;
      else break;
    }
    return Math.min(last + 1, scos.length - 1);
  }, [scos, scoStatus]);

  const gotoSco = useCallback(
    (target: Sco) => {
      if (target.id === currentScoRef.current?.id) return;
      setReady(false);
      setCurrentSco(target);
    },
    [],
  );

  useEffect(() => {
    if (!currentSco) return;
    const sco: Sco = currentSco;

    const api = new Scorm2004API({
      autocommit: true,
      autocommitSeconds: 10,
      // SCORM-spec errors (e.g. 403 on reading an unset cmi.location bookmark)
      // are normal protocol chatter the content handles itself. Keep them off
      // console.error so the Next dev overlay doesn't present them as crashes.
      onLogMessage: (level: number | string, message: string) => {
        if (process.env.NODE_ENV !== "production") console.debug("[scorm]", level, message);
      },
      ...(multi
        ? {
            sequencing: {
              activityTree: {
                id: `course-${courseId}`,
                title,
                children: scos.map((s) => ({
                  id: s.id,
                  title: s.title,
                  isCompleted:
                    (scoCmiRef.current[s.id]?.completion_status as string) === "completed",
                })),
              },
              sequencingControls: { enabled: true, flow: true, choice: true },
            },
          }
        : {}),
    });
    apiRef.current = api;
    window.API_1484_11 = api;

    const savedForSco = multi ? scoCmiRef.current[sco.id] : savedCmi;
    if (savedForSco) {
      api.loadFromJSON({ ...savedForSco, entry: "resume" });
    }

    async function persist(): Promise<RewardInfo[]> {
      const cmi = api.renderCMIToJSONObject().cmi as Record<string, unknown>;
      if (multi) scoCmiRef.current[sco.id] = cmi;
      let minted: RewardInfo[] = [];
      try {
        const res = await fetch("/api/scorm/commit", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ courseId, cmi, ...(multi ? { scoId: sco.id } : {}) }),
        });
        const data = (await res.json()) as { newAwards?: RewardInfo[] };
        minted = data.newAwards ?? [];
      } catch {
        // offline autosave failure is non-fatal; next commit retries
      }
      const c = cmi as { completion_status?: string };
      if (multi) {
        setProgress((p) => ({ ...p, [sco.id]: c.completion_status ?? "unknown" }));
      }
      // Celebrate awards minted by this commit (autocommit or terminate).
      if (minted.length > 0) setRewards(minted);
      return minted;
    }

    api.on("Commit", persist);
    api.on("Terminate", async () => {
      const minted = await persist();
      const goToResults = () => {
        if (minted.length > 0) {
          // Let the celebration play out; Continue completes the redirect.
          pendingRedirectRef.current = `/results/${courseId}`;
        } else {
          router.push(`/results/${courseId}`);
        }
      };
      if (!multi) {
        goToResults();
        return;
      }
      // In a sequenced course, Terminate usually precedes a nav request the
      // sequencing engine resolves (Sequence* events below). If the whole
      // course is done, show results.
      const allDone = scos.every(
        (s) => (scoCmiRef.current[s.id]?.completion_status as string) === "completed",
      );
      if (allDone) goToResults();
    });

    if (multi) {
      const idx = scos.findIndex((s) => s.id === sco.id);
      api.on("SequenceNext", () => {
        const next = scos[idx + 1];
        if (next) gotoSco(next);
      });
      api.on("SequencePrevious", () => {
        const prev = scos[idx - 1];
        if (prev) gotoSco(prev);
      });
      api.on("SequenceChoice", (targetId: string) => {
        const target = scos.find((s) => s.id === targetId);
        if (target) gotoSco(target);
      });
      api.on("SequenceExitAll", () => router.push(`/results/${courseId}`));
    }

    const beforeUnload = () => {
      const cmi = api.renderCMIToJSONObject().cmi;
      navigator.sendBeacon(
        "/api/scorm/commit",
        new Blob(
          [JSON.stringify({ courseId, cmi, ...(multi ? { scoId: sco.id } : {}) })],
          { type: "application/json" },
        ),
      );
    };
    window.addEventListener("beforeunload", beforeUnload);
    // Deferred so the SCORM API is mounted on window before the iframe loads.
    queueMicrotask(() => setReady(true));

    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      delete window.API_1484_11;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, currentSco?.id]);

  // LMS toolbar navigation: inform the sequencing engine, then switch SCOs
  // directly (the outline gating already enforces forced order).
  function navRequest(request: "continue" | "previous") {
    const idx = scos.findIndex((s) => s.id === currentScoRef.current?.id);
    apiRef.current?.processNavigationRequest(request);
    const target = scos[request === "continue" ? idx + 1 : idx - 1];
    if (target && (request === "previous" || scos.indexOf(target) <= maxReachableIndex())) {
      gotoSco(target);
    }
  }

  if (!currentSco) {
    return <p className="p-6 text-sm text-ink-muted">This course has no launchable content.</p>;
  }

  const currentIdx = scos.findIndex((s) => s.id === currentSco.id);
  const launchUrl = `${packageBase}${currentSco.href}`;

  return (
    // Fills the content area only — offset by the sidebar (live --left-nav-width)
    // and the app header, so the course never overlaps the nav.
    <div
      ref={stageRef}
      className="player-stage fixed bottom-0 right-0 flex flex-col bg-card"
      style={{
        left: isFullscreen ? 0 : "var(--left-nav-width)",
        top: isFullscreen ? 0 : "var(--app-header-height)",
      }}
    >
      <div className="flex items-center gap-4 border-b border-line bg-card px-4 py-2 text-sm">
        {multi && (
          <button
            onClick={() => setOutlineOpen((v) => !v)}
            title={outlineOpen ? "Hide outline" : "Show outline"}
            className="rounded-full border border-line-strong px-3 py-1 text-xs transition-colors hover:bg-hoverbg"
          >
            Outline
          </button>
        )}
        <span className="font-medium">{title}</span>
        {multi && <span className="text-ink-muted">· {currentSco.title}</span>}
        <span className="ml-auto flex items-center gap-3">
          {multi && (
            <span className="flex items-center gap-1">
              <button
                onClick={() => navRequest("previous")}
                disabled={currentIdx <= 0}
                className="rounded-full border border-line-strong px-3 py-1 text-xs transition-colors hover:bg-hoverbg disabled:opacity-40"
              >
                ← Previous
              </button>
              <button
                onClick={() => navRequest("continue")}
                disabled={currentIdx >= scos.length - 1 || currentIdx + 1 > maxReachableIndex()}
                className="rounded-full border border-line-strong px-3 py-1 text-xs transition-colors hover:bg-hoverbg disabled:opacity-40"
              >
                Next →
              </button>
            </span>
          )}
          <button
            onClick={toggleFullscreen}
            className="rounded-full border border-line-strong px-3 py-1 text-xs transition-colors hover:bg-hoverbg"
          >
            {isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          </button>
          <a href="/me" className="text-accent hover:underline">
            Exit to my progress
          </a>
        </span>
      </div>
      <div className="flex min-h-0 flex-1">
        {multi && outlineOpen && (
          <nav className="w-60 shrink-0 overflow-y-auto border-r border-line bg-page p-3">
            <p className="px-2 pb-2 text-xs font-medium uppercase tracking-wide text-ink-secondary">
              Course outline
            </p>
            <ol className="space-y-[2px]">
              {scos.map((s, i) => {
                const done = scoStatus(s.id) === "completed";
                const reachable = i <= maxReachableIndex();
                const active = s.id === currentSco.id;
                return (
                  <li key={s.id}>
                    <button
                      onClick={() => reachable && gotoSco(s)}
                      disabled={!reachable}
                      data-selected={active}
                      className="nav-item text-left text-sm disabled:cursor-not-allowed disabled:opacity-45"
                      style={{ height: "auto", paddingBlock: 6 }}
                    >
                      <span className="w-4 shrink-0 text-center text-xs" aria-hidden>
                        {done ? "✓" : reachable ? i + 1 : "🔒"}
                      </span>
                      <span className="nav-label whitespace-normal">{s.title}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}
        {ready && (
          <iframe
            key={currentSco.id}
            src={launchUrl}
            title={`${title} — ${currentSco.title}`}
            className="min-w-0 flex-1 border-0 bg-white"
          />
        )}
      </div>

      {rewards && rewards.length > 0 && (
        <RewardModal
          rewards={rewards}
          onContinue={() => {
            setRewards(null);
            const target = pendingRedirectRef.current;
            pendingRedirectRef.current = null;
            if (target) router.push(target);
          }}
        />
      )}
    </div>
  );
}
