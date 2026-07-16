import Link from "next/link";
import { requireUser } from "@/lib/session";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  const user = await requireUser();
  const { auth_error } = await searchParams;

  if (!user) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="text-3xl font-bold tracking-tight">
          Learn the platform. Earn the badges.
        </h1>
        <p className="mt-4 text-ink-secondary">
          Agentic Academy hosts hands-on training courses and learning
          paths. Sign in with your Agentic account to start — your progress,
          badges, and certificates follow you.
        </p>
        {auth_error && (
          <p className="mt-4 rounded-[8px] bg-[var(--theme-error-background)] px-4 py-2 text-sm text-[var(--theme-error-foreground)]">
            Sign-in failed: {auth_error}. Please try again.
          </p>
        )}
        <a
          href="/api/auth/login"
          className="mt-8 inline-block rounded-full bg-primary px-6 py-3 font-medium text-on-primary transition-colors hover:bg-primary-hover"
        >
          Sign in with Agentic →
        </a>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">
        Welcome back{user.name ? `, ${user.name.split(" ")[0]}` : ""}.
      </h1>
      <p className="mt-2 text-ink-secondary">
        Signed in as {user.email}
        {user.isAdmin && (
          <span className="ml-2 rounded-full bg-[var(--theme-warning-background)] px-2 py-0.5 text-xs font-medium text-[var(--theme-warning-text)]">
            admin
          </span>
        )}
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Link href="/paths" className="rounded-[16px] border border-line bg-card p-6 transition-colors hover:bg-hoverbg">
          <h2 className="font-semibold">Browse learning paths</h2>
          <p className="mt-1 text-sm text-ink-secondary">Enroll and work through courses in order.</p>
        </Link>
        <Link href="/me" className="rounded-[16px] border border-line bg-card p-6 transition-colors hover:bg-hoverbg">
          <h2 className="font-semibold">My progress & badges</h2>
          <p className="mt-1 text-sm text-ink-secondary">Course status, earned badges, and certificates.</p>
        </Link>
      </div>
    </div>
  );
}
