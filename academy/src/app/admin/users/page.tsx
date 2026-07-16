import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { isAdminEmail } from "@/lib/config";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/roles";
import { setUserRole, setUserManager } from "../actions";

const selectCls =
  "max-w-56 rounded-[12px] border border-line-strong bg-card px-3 py-1.5 pr-8 text-sm";
const btnCls =
  "h-[34px] rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-50";

const roleBadgeCls: Record<Role, string> = {
  LEARNER: "bg-muted text-ink-secondary",
  ADMIN: "bg-muted text-ink",
  SUPER_ADMIN: "bg-primary text-on-primary",
};

export default async function AdminUsersPage() {
  const viewer = (await requireUser())!;
  const users = await db.user.findMany({
    orderBy: [{ role: "desc" }, { email: "asc" }],
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      managerId: true,
      createdAt: true,
      _count: { select: { reports: true } },
    },
  });

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Users</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Everyone who has signed in (or was pre-registered by org sync). Users
        are registered automatically on first Agentic sign-in as learners.
        {viewer.isSuperAdmin
          ? " As a super admin you can promote users to admin or super admin."
          : " Only super admins can change roles."}{" "}
        Role changes take effect on the user&apos;s next sign-in. The manager
        field mirrors the Agentic org chart — managers can see reporting data
        for their whole subtree on the My team page.
      </p>

      <div className="mt-6 grid gap-2">
        {users.map((u) => {
          const role = (ROLES as readonly string[]).includes(u.role)
            ? (u.role as Role)
            : "LEARNER";
          const isSelf = u.id === viewer.userId;
          const allowlisted = isAdminEmail(u.email);
          const canEditRole = viewer.isSuperAdmin && !isSelf && !allowlisted;
          return (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line bg-card px-4 py-2 text-sm"
            >
              <span className="min-w-0">
                <span className="font-medium">{u.name ?? u.email}</span>
                {u.name && <span className="ml-2 text-ink-muted">{u.email}</span>}
                {isSelf && <span className="ml-2 text-xs text-ink-muted">(you)</span>}
                <span className="ml-2 text-xs text-ink-muted">
                  · joined {new Date(u.createdAt).toLocaleDateString()}
                  {u._count.reports > 0 &&
                    ` · ${u._count.reports} direct report${u._count.reports === 1 ? "" : "s"}`}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <form action={setUserManager} className="flex items-center gap-2">
                  <input type="hidden" name="userId" value={u.id} />
                  <select
                    name="managerId"
                    defaultValue={u.managerId ?? ""}
                    className={selectCls}
                    title="Manager"
                  >
                    <option value="">No manager</option>
                    {users
                      .filter((m) => m.id !== u.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          ⤷ {m.name ?? m.email}
                        </option>
                      ))}
                  </select>
                  <button className={btnCls}>Set</button>
                </form>
                {canEditRole ? (
                  <form action={setUserRole} className="flex items-center gap-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <select name="role" defaultValue={role} className={selectCls}>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    <button className={btnCls}>Save</button>
                  </form>
                ) : (
                  <>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${roleBadgeCls[role]}`}
                    >
                      {ROLE_LABELS[role]}
                    </span>
                    {allowlisted && (
                      <span
                        className="text-xs text-ink-muted"
                        title="On the ADMIN_EMAILS allowlist — always a super admin"
                      >
                        allowlisted
                      </span>
                    )}
                  </>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
