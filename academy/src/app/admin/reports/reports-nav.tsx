"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/admin/reports", label: "Overview", exact: true },
  { href: "/admin/reports/courses", label: "Courses" },
  { href: "/admin/reports/learners", label: "Learners" },
  { href: "/admin/reports/teams", label: "Teams" },
  { href: "/admin/reports/paths", label: "Paths" },
  { href: "/admin/reports/roles", label: "Roles" },
];

export function ReportsNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap gap-1 border-b border-line">
      {tabs.map((t) => {
        const selected = t.exact ? pathname === t.href : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`-mb-px rounded-t-[8px] border-b-2 px-3 py-2 text-sm transition-colors ${
              selected
                ? "border-primary font-medium text-ink"
                : "border-transparent text-ink-secondary hover:bg-hoverbg hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
