"use client";

import { useState } from "react";
import { Modal } from "./modal";
import { CourseUploader } from "./uploader";
import { CourseGenerator } from "./course-generator";

// "Add course" affordances collapsed into modals so the course list leads.
export function CourseActionsBar() {
  const [open, setOpen] = useState<"upload" | "generate" | null>(null);

  return (
    <>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setOpen("upload")}
          className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover"
        >
          Upload package
        </button>
        <button
          type="button"
          onClick={() => setOpen("generate")}
          className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg"
        >
          Generate with AI
        </button>
      </div>

      {open === "upload" && (
        <Modal title="Upload a SCORM package" onClose={() => setOpen(null)} wide>
          <CourseUploader />
        </Modal>
      )}
      {open === "generate" && (
        <Modal title="Generate a course with AI" onClose={() => setOpen(null)} wide>
          <p className="mb-4 text-sm text-ink-muted">
            A Agentic agent researches internal knowledge and builds a SCORM package
            automatically.
          </p>
          <CourseGenerator bare />
        </Modal>
      )}
    </>
  );
}
