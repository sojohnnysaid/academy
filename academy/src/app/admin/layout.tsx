import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";

// The admin menu lives in the main left sidebar (AppNav renders it in place
// of the learner nav for /admin routes), so this layout only gates access.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user?.isAdmin) redirect("/");

  return <div className="min-w-0">{children}</div>;
}
