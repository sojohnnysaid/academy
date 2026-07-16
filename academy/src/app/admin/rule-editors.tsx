"use client";

import { useMemo, useState } from "react";
import {
  createBadgeRule,
  updateBadgeRule,
  deleteBadgeRule,
  createCertRule,
  updateCertRule,
  deleteCertRule,
} from "./actions";
import { Modal } from "./modal";
import { SearchSelect } from "./search-select";

const inputCls =
  "rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-sm";
// extra right padding keeps option text clear of the native chevron
const selectCls = `${inputCls} pr-8`;
const btnCls =
  "h-[34px] rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover";
const ghostBtnCls =
  "rounded-full border border-line-strong px-3 py-1 text-xs transition-colors hover:bg-hoverbg";

type Option = { id: string; name: string };
type TierOption = Option & { metal?: string | null };

export type BadgeRuleData = {
  id: string;
  name: string;
  kind: string;
  courseIds: string[];
  threshold: number | null;
  role: string;
  tier: string;
  title: string | null;
};
export type CertRuleData = { id: string; pathId: string; pathTitle: string; role: string; tier: string };

function RoleTierSelects({ roles, tiers, role, tier }: {
  roles: Option[]; tiers: TierOption[]; role?: string; tier?: string;
}) {
  return (
    <>
      <select name="role" className={selectCls} defaultValue={role ?? "SE"}>
        {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
      <select name="tier" className={selectCls} defaultValue={tier ?? "foundations"}>
        {tiers.map((t) => (
          <option key={t.id} value={t.id}>{t.name}{t.metal ? ` (${t.metal})` : ""}</option>
        ))}
      </select>
    </>
  );
}

// Searchable multi-select for course sets: filter box over a scrollable
// checkbox list, with selected courses pinned to the top.
function CourseMultiSelect({ courses, selected, onChange }: {
  courses: Option[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = q
      ? courses.filter((c) => c.name.toLowerCase().includes(q))
      : courses;
    return [...matches].sort(
      (a, b) => Number(selected.includes(b.id)) - Number(selected.includes(a.id)),
    );
  }, [courses, query, selected]);

  function toggle(id: string) {
    onChange(selected.includes(id) ? selected.filter((c) => c !== id) : [...selected, id]);
  }

  return (
    <div className="rounded-[12px] border border-line">
      <div className="border-b border-line p-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Filter ${courses.length} courses…`}
          className="w-full rounded-[8px] border border-line bg-transparent px-2 py-1 text-sm outline-none placeholder:text-ink-muted"
        />
      </div>
      <div className="max-h-48 overflow-y-auto p-2">
        {rows.map((c) => (
          <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-[8px] px-2 py-1 text-sm transition-colors hover:bg-hoverbg">
            <input
              type="checkbox"
              checked={selected.includes(c.id)}
              onChange={() => toggle(c.id)}
            />
            <span className="truncate">{c.name}</span>
          </label>
        ))}
        {rows.length === 0 && <p className="px-2 py-1 text-sm text-ink-muted">No matches</p>}
      </div>
      <p className="border-t border-line px-3 py-1.5 text-xs text-ink-muted">
        {selected.length} selected
      </p>
    </div>
  );
}

function BadgeRuleForm({ rule, courses, roles, tiers, onDone }: {
  rule?: BadgeRuleData;
  courses: Option[];
  roles: Option[];
  tiers: TierOption[];
  onDone: () => void;
}) {
  const [kind, setKind] = useState(rule?.kind ?? "COURSE_SET");
  const [courseIds, setCourseIds] = useState<string[]>(rule?.courseIds ?? []);

  return (
    <form
      action={async (fd) => {
        if (rule) await updateBadgeRule(fd);
        else await createBadgeRule(fd);
        onDone();
      }}
      className="grid gap-3"
    >
      {rule && <input type="hidden" name="id" value={rule.id} />}
      {courseIds.map((id) => (
        <input key={id} type="hidden" name="courseIds" value={id} />
      ))}

      <label className="grid gap-1 text-sm">
        <span className="text-ink-secondary">Rule name</span>
        <input name="name" defaultValue={rule?.name} required className={inputCls} placeholder="e.g. Support Foundations" />
      </label>

      <div className="flex flex-wrap gap-2">
        <label className="grid gap-1 text-sm">
          <span className="text-ink-secondary">Type</span>
          <select name="kind" className={selectCls} defaultValue={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="COURSE_SET">Complete specific courses</option>
            <option value="MILESTONE">Total courses milestone</option>
          </select>
        </label>
        {kind === "MILESTONE" && (
          <label className="grid gap-1 text-sm">
            <span className="text-ink-secondary">Courses required</span>
            <input
              name="threshold"
              type="number"
              min="1"
              defaultValue={rule?.threshold ?? 1}
              className={`${inputCls} w-28`}
            />
          </label>
        )}
      </div>

      {kind === "COURSE_SET" && (
        <div className="grid gap-1 text-sm">
          <span className="text-ink-secondary">Courses to complete</span>
          <CourseMultiSelect courses={courses} selected={courseIds} onChange={setCourseIds} />
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <label className="grid gap-1 text-sm">
          <span className="text-ink-secondary">Role / tier</span>
          <span className="flex gap-2">
            <RoleTierSelects roles={roles} tiers={tiers} role={rule?.role} tier={rule?.tier} />
          </span>
        </label>
        <label className="grid flex-1 gap-1 text-sm">
          <span className="text-ink-secondary">Custom badge title (optional)</span>
          <input name="title" defaultValue={rule?.title ?? ""} className={inputCls} />
        </label>
      </div>

      <div className="mt-1 flex justify-end gap-2">
        <button type="button" onClick={onDone} className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg">
          Cancel
        </button>
        <button className={btnCls}>{rule ? "Save changes" : "Create badge rule"}</button>
      </div>
    </form>
  );
}

export function NewBadgeRuleButton({ courses, roles, tiers }: {
  courses: Option[]; roles: Option[]; tiers: TierOption[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnCls}>
        New badge rule
      </button>
      {open && (
        <Modal title="New badge rule" onClose={() => setOpen(false)} wide>
          <BadgeRuleForm courses={courses} roles={roles} tiers={tiers} onDone={() => setOpen(false)} />
        </Modal>
      )}
    </>
  );
}

export function BadgeRuleEditor({ rule, courses, roles, tiers }: {
  rule: BadgeRuleData;
  courses: Option[];
  roles: Option[];
  tiers: TierOption[];
}) {
  const [editing, setEditing] = useState(false);

  return (
    <li className="flex items-center justify-between gap-3 rounded-[12px] border border-line bg-card px-4 py-2">
      <span className="min-w-0">
        <span className="font-medium">{rule.name}</span>{" "}
        <span className="text-ink-muted">
          — {rule.kind === "COURSE_SET"
            ? `${rule.courseIds.length} course set`
            : `${rule.threshold}+ courses`} · {rule.role}/{rule.tier}
          {rule.title && ` · "${rule.title}"`}
        </span>
      </span>
      <span className="ml-4 flex shrink-0 gap-2">
        <button type="button" onClick={() => setEditing(true)} className={ghostBtnCls}>
          Edit
        </button>
        <button
          type="button"
          onClick={() => {
            if (confirm("Delete this rule? Existing awards are kept.")) deleteBadgeRule(rule.id);
          }}
          className={`${ghostBtnCls} text-[var(--theme-error-foreground)]`}
        >
          Delete
        </button>
      </span>

      {editing && (
        <Modal title={`Edit badge rule — ${rule.name}`} onClose={() => setEditing(false)} wide>
          <BadgeRuleForm
            rule={rule}
            courses={courses}
            roles={roles}
            tiers={tiers}
            onDone={() => setEditing(false)}
          />
        </Modal>
      )}
    </li>
  );
}

function CertRuleForm({ rule, paths, roles, tiers, onDone }: {
  rule?: CertRuleData;
  paths: Option[];
  roles: Option[];
  tiers: TierOption[];
  onDone: () => void;
}) {
  return (
    <form
      action={async (fd) => {
        if (rule) await updateCertRule(fd);
        else await createCertRule(fd);
        onDone();
      }}
      className="grid gap-3"
    >
      {rule && <input type="hidden" name="id" value={rule.id} />}
      <label className="grid gap-1 text-sm">
        <span className="text-ink-secondary">Learning path</span>
        <SearchSelect
          name="pathId"
          required
          placeholder="Find a path…"
          defaultValue={rule?.pathId}
          options={paths.map((p) => ({ id: p.id, label: p.name }))}
          widthClass="w-full"
        />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-ink-secondary">Role / tier</span>
        <span className="flex gap-2">
          <RoleTierSelects roles={roles} tiers={tiers} role={rule?.role} tier={rule?.tier} />
        </span>
      </label>
      <div className="mt-1 flex justify-end gap-2">
        <button type="button" onClick={onDone} className="rounded-full border border-line-strong px-4 py-1.5 text-sm transition-colors hover:bg-hoverbg">
          Cancel
        </button>
        <button className={btnCls}>{rule ? "Save changes" : "Create cert rule"}</button>
      </div>
    </form>
  );
}

export function NewCertRuleButton({ paths, roles, tiers }: {
  paths: Option[]; roles: Option[]; tiers: TierOption[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnCls}>
        New cert rule
      </button>
      {open && (
        <Modal title="New certificate rule" onClose={() => setOpen(false)}>
          <CertRuleForm paths={paths} roles={roles} tiers={tiers} onDone={() => setOpen(false)} />
        </Modal>
      )}
    </>
  );
}

export function CertRuleEditor({ rule, paths, roles, tiers }: {
  rule: CertRuleData;
  paths: Option[];
  roles: Option[];
  tiers: TierOption[];
}) {
  const [editing, setEditing] = useState(false);

  return (
    <li className="flex items-center justify-between gap-3 rounded-[12px] border border-line bg-card px-4 py-2">
      <span className="min-w-0">
        <span className="font-medium">{rule.pathTitle}</span>{" "}
        <span className="text-ink-muted">→ certificate · {rule.role}/{rule.tier}</span>
      </span>
      <span className="ml-4 flex shrink-0 gap-2">
        <button type="button" onClick={() => setEditing(true)} className={ghostBtnCls}>
          Edit
        </button>
        <button
          type="button"
          onClick={() => {
            if (confirm("Delete this rule? Existing awards are kept.")) deleteCertRule(rule.id);
          }}
          className={`${ghostBtnCls} text-[var(--theme-error-foreground)]`}
        >
          Delete
        </button>
      </span>

      {editing && (
        <Modal title={`Edit certificate rule — ${rule.pathTitle}`} onClose={() => setEditing(false)}>
          <CertRuleForm
            rule={rule}
            paths={paths}
            roles={roles}
            tiers={tiers}
            onDone={() => setEditing(false)}
          />
        </Modal>
      )}
    </li>
  );
}
