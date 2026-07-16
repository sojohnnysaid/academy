"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function CourseUploader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.append("package", file);
    const res = await fetch("/api/admin/courses", { method: "POST", body: fd });
    setBusy(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      setError(body.error);
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) upload(f);
        }}
        className={`rounded-[16px] border-2 border-dashed p-10 text-center text-sm transition-colors ${
          over ? "border-accent bg-muted text-accent" : "border-line-strong text-ink-muted"
        }`}
      >
        {busy ? (
          "Uploading & parsing…"
        ) : (
          <>
            Drag a SCORM 2004 .zip here, or{" "}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="font-medium text-accent hover:underline"
            >
              choose a file
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
          </>
        )}
      </div>
      {error && (
        <p className="mt-3 rounded-[8px] bg-[var(--theme-error-background)] px-4 py-2 text-sm text-[var(--theme-error-foreground)]">
          {error}
        </p>
      )}
    </div>
  );
}
