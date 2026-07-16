"use client";

// Left sidebar modeled on scio's CollapsibleNav: 260px expanded / 64px icon
// rail, 30px nav rows with 16px icons, hover fill = primaryHighlight @ 8%,
// logo top-left, user menu pinned to the bottom.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type NavUser = {
  name: string | null;
  email: string;
  isAdmin: boolean;
  hasReports?: boolean;
} | null;

const ICON = { width: 16, height: 16, fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const icons = {
  home: (
    <svg {...ICON} viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>
  ),
  paths: (
    <svg {...ICON} viewBox="0 0 24 24"><circle cx="6" cy="5" r="2.2" /><circle cx="18" cy="12" r="2.2" /><circle cx="6" cy="19" r="2.2" /><path d="M8.2 5H14a4 4 0 0 1 0 8H8.2M8.2 19H12" /></svg>
  ),
  progress: (
    <svg {...ICON} viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-6M22 20H2" /></svg>
  ),
  team: (
    <svg {...ICON} viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2" /><path d="M3 20v-1a6 6 0 0 1 12 0v1" /><circle cx="17.5" cy="9.5" r="2.4" /><path d="M16.5 14.6a4.6 4.6 0 0 1 5 4.4v1" /></svg>
  ),
  admin: (
    <svg {...ICON} viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.09a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1Z" /></svg>
  ),
  collapse: (
    <svg {...ICON} viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></svg>
  ),
  back: (
    <svg {...ICON} viewBox="0 0 24 24"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
  ),
  courses: (
    <svg {...ICON} viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14Z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></svg>
  ),
  rules: (
    <svg {...ICON} viewBox="0 0 24 24"><circle cx="12" cy="9" r="5" /><path d="M8.5 13.5 7 22l5-3 5 3-1.5-8.5" /></svg>
  ),
  learners: (
    <svg {...ICON} viewBox="0 0 24 24"><path d="M2 8.5 12 4l10 4.5L12 13 2 8.5Z" /><path d="M6 10.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5" /><path d="M22 8.5V14" /></svg>
  ),
  users: (
    <svg {...ICON} viewBox="0 0 24 24"><circle cx="12" cy="7.5" r="3.5" /><path d="M4 21v-1a8 8 0 0 1 16 0v1" /></svg>
  ),
  reports: (
    <svg {...ICON} viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M8 16v-5M12 16V8M16 16v-3" /></svg>
  ),
};

const adminItems = [
  { href: "/admin/courses", label: "Courses", icon: icons.courses },
  { href: "/admin/paths", label: "Learning paths", icon: icons.paths },
  { href: "/admin/teams", label: "Teams & governance", icon: icons.team },
  { href: "/admin/rules", label: "Badge & cert rules", icon: icons.rules },
  { href: "/admin/learners", label: "Learners & awards", icon: icons.learners },
  { href: "/admin/users", label: "Users & roles", icon: icons.users },
  { href: "/admin/reports", label: "Course reports", icon: icons.reports },
];

function NavItem({ href, icon, label, selected, collapsed }: {
  href: string; icon: React.ReactNode; label: string; selected: boolean; collapsed: boolean;
}) {
  return (
    <Link href={href} className="nav-item text-sm" data-selected={selected} title={collapsed ? label : undefined}>
      {icon}
      <span className="nav-label">{label}</span>
    </Link>
  );
}

// Bottom-left user avatar opens a popup menu (scio user-menu pattern):
// Admin Console entry for admins, sign out for everyone.
function UserMenu({ user }: { user: NonNullable<NavUser> }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="nav-item h-auto w-full py-2 text-left"
        style={{ paddingInline: 8 }}
        title="Account menu"
      >
        <span className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px] bg-primary text-xs font-medium text-on-primary">
          {(user.name ?? user.email).slice(0, 1).toUpperCase()}
        </span>
        <span className="nav-label min-w-0">
          <span className="block truncate text-sm font-medium">{user.name ?? user.email}</span>
          <span className="block truncate text-xs text-ink-secondary">{user.email}</span>
        </span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-[calc(100%+6px)] left-2 z-50 w-56 rounded-[12px] border border-line bg-card p-1 shadow-lg"
        >
          {user.isAdmin && (
            <Link
              href="/admin"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-[8px] px-3 py-2 text-sm transition-colors hover:bg-hoverbg"
            >
              {icons.admin}
              Admin Console
            </Link>
          )}
          <form action="/api/auth/logout" method="post">
            <button
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-sm transition-colors hover:bg-hoverbg"
            >
              <svg {...ICON} viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></svg>
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export function AppNav({ user }: { user: NavUser }) {
  const pathname = usePathname();
  const [userCollapsed, setUserCollapsed] = useState(false);
  // While a course is playing the rail auto-minimizes (and the header hides,
  // via .in-player CSS) to give the content maximum room. The learner can
  // still expand it manually for that session.
  const playerMode = pathname.startsWith("/player/");
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const collapsed = playerMode ? !playerExpanded : userCollapsed;

  useEffect(() => {
    queueMicrotask(() => setUserCollapsed(localStorage.getItem("nav-collapsed") === "1"));
  }, []);

  useEffect(() => {
    setPlayerExpanded(false);
    document.documentElement.classList.toggle("in-player", playerMode);
    return () => document.documentElement.classList.remove("in-player");
  }, [playerMode]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--left-nav-width",
      collapsed ? "var(--nav-collapsed-width)" : "var(--nav-expanded-width)",
    );
  }, [collapsed]);

  function toggle() {
    if (playerMode) {
      setPlayerExpanded((v) => !v);
      return;
    }
    const next = !userCollapsed;
    setUserCollapsed(next);
    localStorage.setItem("nav-collapsed", next ? "1" : "0");
  }

  const isSelected = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  // Inside the Admin Console the admin menu replaces the regular nav; a back
  // row at the top returns to the learner-facing app.
  const adminMode = pathname.startsWith("/admin") && user?.isAdmin;

  return (
    <nav
      className="app-nav sticky top-0 flex h-screen shrink-0 flex-col overflow-hidden"
      data-collapsed={collapsed}
      style={{ width: collapsed ? "var(--nav-collapsed-width)" : "var(--nav-expanded-width)" }}
    >
      <div className="flex flex-1 flex-col p-3 pt-4">
        {/* top row: logo + collapse toggle */}
        <div className="flex h-[30px] items-center justify-between">
          {!collapsed && (
            <Link href="/" className="ml-[10px] font-heading text-[15px] font-medium tracking-tight">
              agentic <span className="text-ink-secondary">academy</span>
            </Link>
          )}
          <button
            onClick={toggle}
            title={collapsed ? "Expand navigation" : "Collapse navigation"}
            className="flex h-[30px] w-[30px] items-center justify-center rounded-[8px] text-ink-secondary hover:bg-[var(--nav-highlight)] hover:text-ink"
          >
            {icons.collapse}
          </button>
        </div>

        {/* primary nav */}
        {adminMode ? (
          <div className="mt-4 flex flex-col gap-[2px]">
            <NavItem href="/" icon={icons.back} label="Back to Academy" selected={false} collapsed={collapsed} />
            {!collapsed && (
              <p className="mt-4 mb-1 px-[10px] text-xs font-medium uppercase tracking-wide text-ink-muted">
                Admin Console
              </p>
            )}
            {collapsed && <div className="mt-3 mb-1 border-t border-line" />}
            {adminItems.map((i) => (
              <NavItem
                key={i.href}
                href={i.href}
                icon={i.icon}
                label={i.label}
                selected={isSelected(i.href)}
                collapsed={collapsed}
              />
            ))}
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-[2px]">
            <NavItem href="/" icon={icons.home} label="Home" selected={isSelected("/")} collapsed={collapsed} />
            {user && (
              <>
                <NavItem href="/paths" icon={icons.paths} label="Learning paths" selected={isSelected("/paths")} collapsed={collapsed} />
                <NavItem href="/me" icon={icons.progress} label="My progress" selected={isSelected("/me")} collapsed={collapsed} />
                {(user.hasReports || user.isAdmin) && (
                  <NavItem href="/team" icon={icons.team} label="My team" selected={isSelected("/team")} collapsed={collapsed} />
                )}
              </>
            )}
          </div>
        )}

        {/* bottom group: user menu */}
        <div className="mt-auto">
          {user && <UserMenu user={user} />}
        </div>
      </div>
    </nav>
  );
}
