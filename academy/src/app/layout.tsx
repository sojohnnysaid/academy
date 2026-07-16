import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { ThemeToggle } from "./theme-toggle";
import { AppNav } from "./app-nav";
import "./globals.css";

// Applied before hydration so a saved dark preference doesn't flash light.
const themeInit = `(function(){try{var m=localStorage.getItem("theme")||"auto";var d=m==="dark"||(m==="auto"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark-theme",d)}catch(e){}})()`;

// Agentic headings use DM Sans (self-hosted in the Agentic app; Google-served here)
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });

export const metadata: Metadata = {
  title: "Agentic Academy",
  description: "Learn the platform. Earn the badges.",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await requireUser();
  const reportCount = user
    ? await db.user.count({ where: { managerId: user.userId } })
    : 0;
  const navUser = user ? { ...user, hasReports: reportCount > 0 } : null;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className={`${dmSans.variable} flex min-h-screen bg-page font-sans text-ink antialiased`}>
        <AppNav user={navUser} />
        <div className="flex min-w-0 flex-1 flex-col bg-card">
          {/* AppHeader: 64px sticky, background + border-light, 24px inline padding */}
          <header className="app-header sticky top-0 z-10 flex min-h-[var(--app-header-height)] items-center justify-between gap-3 border-b border-line bg-card px-6">
            <span className="font-heading text-[15px] font-medium tracking-tight">
              Agentic <span className="text-brand">Academy</span>
            </span>
            <div className="flex items-center gap-3 text-sm">
              <ThemeToggle />
              {!user && (
                <a
                  href="/api/auth/login"
                  className="flex h-[34px] items-center rounded-full bg-primary px-4 font-medium text-on-primary transition-colors hover:bg-primary-hover"
                >
                  Sign in with Agentic
                </a>
              )}
            </div>
          </header>
          <main className="mx-auto w-full max-w-5xl px-6 py-10">{children}</main>
        </div>
      </body>
    </html>
  );
}
