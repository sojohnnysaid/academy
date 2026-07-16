import type { ReactNode } from "react";
import { ReportsNav } from "./reports-nav";

export default function ReportsLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Training analytics by course, learner, team, path, and role.
      </p>
      <div className="mt-4">
        <ReportsNav />
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}
