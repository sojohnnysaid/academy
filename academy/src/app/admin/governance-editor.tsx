"use client";

import { useState, useTransition } from "react";
import { Modal } from "./modal";
import { SearchSelect } from "./search-select";
import { StatusPill, FreshnessDot } from "./governance-badges";
import {
  addApprover,
  removeApprover,
  setApproverMode,
  setContentStatus,
  setFreshness,
  assignCourseToTeam,
  assignPathToTeam,
} from "./actions";

const inputCls = "rounded-[12px] border border-line-strong bg-card px-3 py-1.5 text-sm";
const smallBtnCls =
  "rounded-full border border-line-strong px-3 py-1 text-xs transition-colors hover:bg-hoverbg";
const primaryBtnCls =
  "rounded-full bg-primary px-3 py-1 text-xs font-medium text-on-primary transition-colors hover:bg-primary-hover";

export type UserOption = { id: string; label: string; hint?: string };
export type TeamOption = { id: string; name: string };

export type EffectiveApproverView = {
  userId: string;
  name: string | null;
  email: string;
  source: string;
  delegates: { userId: string; name: string | null; email: string; source: string }[];
};

export type OwnApproverRow = {
  id: string;
  domain: string;
  action: string;
  userId: string;
  userLabel: string;
  delegateForUserId: string | null;
  delegateForLabel: string | null;
};

export type GovernanceView = {
  status: string;
  freshness: string | null;
  freshnessNote: string | null;
  freshnessUpdatedAt: string | null;
  freshnessUpdatedBy: string | null;
  teamId: string | null;
  teamName: string | null;
  contentApproverMode: string;
  awardApproverMode: string;
  contentApprovers: EffectiveApproverView[];
  awardApprovers: EffectiveApproverView[];
};

function displayName(a: { name: string | null; email: string }) {
  return a.name || a.email;
}

// Effective approver list + management forms for one domain at one scope.
// Used at team scope (no mode controls) and at path/course scope (with
// inherit/override + add/remove semantics).
export function ApproverDomainEditor({
  scopeType,
  scopeId,
  domain,
  domainLabel,
  users,
  effective,
  ownRows,
  mode,
  entity,
}: {
  scopeType: "TEAM" | "PATH" | "COURSE";
  scopeId: string;
  domain: "CONTENT" | "AWARD";
  domainLabel: string;
  users: UserOption[];
  effective: EffectiveApproverView[];
  ownRows: OwnApproverRow[];
  // mode + entity only for path/course scopes
  mode?: string;
  entity?: "course" | "path";
}) {
  const [pending, startTransition] = useTransition();
  const [formKind, setFormKind] = useState<"approver" | "delegate" | "remove" | null>(null);
  const rows = ownRows.filter((r) => r.domain === domain);
  const isTeamScope = scopeType === "TEAM";

  return (
    <div className="rounded-[12px] border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{domainLabel} approvers</h4>
        {!isTeamScope && entity && (
          <form
            action={setApproverMode}
            className="flex items-center gap-1 text-xs text-ink-muted"
          >
            <input type="hidden" name="entity" value={entity} />
            <input type="hidden" name="id" value={scopeId} />
            <input type="hidden" name="domain" value={domain} />
            <span>Inheritance:</span>
            {(["INHERIT", "OVERRIDE"] as const).map((m) => (
              <button
                key={m}
                name="mode"
                value={m}
                disabled={mode === m}
                className={`rounded-full px-2 py-0.5 transition-colors ${
                  mode === m
                    ? "bg-[var(--theme-selected)] font-medium text-ink"
                    : "hover:bg-hoverbg"
                }`}
              >
                {m === "INHERIT" ? "Inherit" : "Override"}
              </button>
            ))}
          </form>
        )}
      </div>

      <ul className="mt-2 space-y-1 text-sm">
        {effective.map((a) => (
          <li key={a.userId}>
            <span className="font-medium">{displayName(a)}</span>
            <span className="ml-1.5 rounded-full bg-muted px-1.5 py-px text-[10px] uppercase tracking-wide text-ink-muted">
              {a.source === "TEAM" ? "from team" : a.source === "PATH" ? "from path" : "this level"}
            </span>
            {a.delegates.length > 0 && (
              <span className="ml-2 text-xs text-ink-muted">
                delegates: {a.delegates.map(displayName).join(", ")}
              </span>
            )}
          </li>
        ))}
        {effective.length === 0 && (
          <li className="text-xs text-ink-muted">No effective approvers.</li>
        )}
      </ul>

      {rows.length > 0 && (
        <div className="mt-2 border-t border-line pt-2">
          <p className="text-[11px] uppercase tracking-wide text-ink-muted">
            Set at this level
          </p>
          <ul className="mt-1 space-y-1 text-xs">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-2">
                <span>
                  {r.delegateForUserId
                    ? `${r.userLabel} — delegate for ${r.delegateForLabel}`
                    : r.action === "REMOVE"
                      ? `${r.userLabel} — removed from inherited set`
                      : r.userLabel}
                </span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => startTransition(() => removeApprover(r.id))}
                  className="text-[var(--theme-error-foreground)] hover:underline"
                >
                  undo
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={smallBtnCls} onClick={() => setFormKind("approver")}>
          + Approver
        </button>
        {effective.length > 0 && (
          <button type="button" className={smallBtnCls} onClick={() => setFormKind("delegate")}>
            + Delegate
          </button>
        )}
        {!isTeamScope && mode === "INHERIT" && effective.some((a) => a.source !== scopeType) && (
          <button type="button" className={smallBtnCls} onClick={() => setFormKind("remove")}>
            − Remove inherited
          </button>
        )}
      </div>

      {formKind && (
        <form
          action={async (fd) => {
            await addApprover(fd);
            setFormKind(null);
          }}
          className="mt-2 flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="scopeType" value={scopeType} />
          <input type="hidden" name="scopeId" value={scopeId} />
          <input type="hidden" name="domain" value={domain} />
          <input type="hidden" name="action" value={formKind === "remove" ? "REMOVE" : "ADD"} />
          {formKind === "remove" ? (
            <SearchSelect
              name="userId"
              required
              placeholder="Inherited approver to remove…"
              widthClass="w-56"
              options={effective
                .filter((a) => a.source !== scopeType)
                .map((a) => ({ id: a.userId, label: displayName(a), hint: a.email }))}
            />
          ) : (
            <SearchSelect
              name="userId"
              required
              placeholder={formKind === "delegate" ? "Delegate…" : "Approver…"}
              widthClass="w-56"
              options={users}
            />
          )}
          {formKind === "delegate" && (
            <SearchSelect
              name="delegateForUserId"
              required
              placeholder="Acts on behalf of…"
              widthClass="w-56"
              options={effective.map((a) => ({ id: a.userId, label: displayName(a), hint: a.email }))}
            />
          )}
          <button className={primaryBtnCls}>Save</button>
          <button type="button" className={smallBtnCls} onClick={() => setFormKind(null)}>
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}

const STATUS_OPTIONS = [
  { id: "DRAFT", label: "Draft" },
  { id: "IN_REVIEW", label: "In review" },
  { id: "APPROVED", label: "Approved" },
  { id: "DEPRECATED", label: "Deprecated" },
];

const FRESHNESS_OPTIONS = [
  { id: "GREEN", label: "Green — fresh" },
  { id: "YELLOW", label: "Yellow — aging" },
  { id: "RED", label: "Red — stale" },
];

// "Governance" button + modal for a course or learning path.
export function GovernanceButton({
  entity,
  id,
  title,
  view,
  teams,
  users,
  ownRows,
}: {
  entity: "course" | "path";
  id: string;
  title: string;
  view: GovernanceView;
  teams: TeamOption[];
  users: UserOption[];
  ownRows: OwnApproverRow[];
}) {
  const [open, setOpen] = useState(false);
  const scopeType = entity === "course" ? "COURSE" : "PATH";
  const assignAction = entity === "course" ? assignCourseToTeam : assignPathToTeam;
  const idField = entity === "course" ? "courseId" : "pathId";

  return (
    <>
      <button type="button" className={smallBtnCls} onClick={() => setOpen(true)}>
        Governance
      </button>
      {open && (
        <Modal title={`Governance — ${title}`} onClose={() => setOpen(false)} wide>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <StatusPill status={view.status} />
              <FreshnessDot freshness={view.freshness} note={view.freshnessNote} />
              {view.freshnessUpdatedBy && (
                <span className="text-xs text-ink-muted">
                  rated by {view.freshnessUpdatedBy}
                  {view.freshnessUpdatedAt &&
                    ` on ${new Date(view.freshnessUpdatedAt).toLocaleDateString()}`}
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <form action={assignAction} className="flex items-end gap-2">
                <label className="block text-xs text-ink-muted">
                  Team
                  <div className="mt-1">
                    <input type="hidden" name={idField} value={id} />
                    <SearchSelect
                      name="teamId"
                      placeholder="No team"
                      defaultValue={view.teamId ?? undefined}
                      widthClass="w-48"
                      options={[
                        { id: "", label: "No team" },
                        ...teams.map((t) => ({ id: t.id, label: t.name })),
                      ]}
                    />
                  </div>
                </label>
                <button className={primaryBtnCls}>Set</button>
              </form>

              <form action={setContentStatus} className="flex items-end gap-2">
                <label className="block text-xs text-ink-muted">
                  Status
                  <div className="mt-1">
                    <input type="hidden" name="entity" value={entity} />
                    <input type="hidden" name="id" value={id} />
                    <select name="status" defaultValue={view.status} className={inputCls}>
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
                <button className={primaryBtnCls}>Set</button>
              </form>
            </div>

            <form action={setFreshness} className="flex flex-wrap items-end gap-2">
              <label className="block text-xs text-ink-muted">
                Freshness
                <div className="mt-1">
                  <input type="hidden" name="entity" value={entity} />
                  <input type="hidden" name="id" value={id} />
                  <select name="freshness" defaultValue={view.freshness ?? "GREEN"} className={inputCls}>
                    {FRESHNESS_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
              <label className="block flex-1 text-xs text-ink-muted">
                Note (optional)
                <input
                  name="note"
                  defaultValue={view.freshnessNote ?? ""}
                  placeholder="e.g. screenshots outdated after Q3 UI refresh"
                  className={`${inputCls} mt-1 w-full`}
                />
              </label>
              <button className={primaryBtnCls}>Rate</button>
            </form>

            {view.teamName && (
              <p className="text-xs text-ink-muted">
                Inheriting from team <span className="font-medium">{view.teamName}</span>
                {entity === "course" && " (and any containing learning paths)"}.
              </p>
            )}

            <ApproverDomainEditor
              scopeType={scopeType}
              scopeId={id}
              domain="CONTENT"
              domainLabel="Content"
              users={users}
              effective={view.contentApprovers}
              ownRows={ownRows}
              mode={view.contentApproverMode}
              entity={entity}
            />
            <ApproverDomainEditor
              scopeType={scopeType}
              scopeId={id}
              domain="AWARD"
              domainLabel="Badge & certificate"
              users={users}
              effective={view.awardApprovers}
              ownRows={ownRows}
              mode={view.awardApproverMode}
              entity={entity}
            />
          </div>
        </Modal>
      )}
    </>
  );
}
