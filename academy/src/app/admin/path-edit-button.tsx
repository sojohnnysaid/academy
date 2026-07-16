"use client";

import { useState } from "react";
import { updatePath } from "./actions";
import { Modal } from "./modal";

const inputCls =
  "rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-sm";

export function PathEditButton({ path }: {
  path: { id: string; title: string; description: string | null };
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-line-strong px-3 py-1 text-xs transition-colors hover:bg-hoverbg"
      >
        Edit
      </button>
      {open && (
        <Modal title={`Edit path — ${path.title}`} onClose={() => setOpen(false)}>
          <form
            action={async (fd) => {
              await updatePath(fd);
              setOpen(false);
            }}
            className="grid gap-3"
          >
            <input type="hidden" name="id" value={path.id} />
            <label className="grid gap-1 text-sm">
              <span className="text-ink-secondary">Title</span>
              <input name="title" defaultValue={path.title} required className={inputCls} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-ink-secondary">Description</span>
              <textarea
                name="description"
                defaultValue={path.description ?? ""}
                rows={3}
                className={`${inputCls} resize-y`}
              />
            </label>
            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg"
              >
                Cancel
              </button>
              <button className="h-[34px] rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover">
                Save changes
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
