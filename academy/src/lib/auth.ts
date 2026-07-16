import { db } from "./db";
import { config, isAdminEmail } from "./config";
import { getSession } from "./session";
import { isRole } from "./roles";

/**
 * Upserts the user from verified identity claims and writes the session.
 * Every first sign-in registers the user as a LEARNER; emails on the
 * ADMIN_EMAILS allowlist are bootstrapped (and kept) as SUPER_ADMIN. Roles
 * assigned in /admin/users are otherwise preserved across sign-ins.
 */
export async function signIn(claims: { sub: string; email: string; name?: string }) {
  const bootstrapSuperAdmin = isAdminEmail(claims.email);
  const data = {
    agenticSub: claims.sub,
    email: claims.email,
    name: claims.name ?? undefined,
    ...(bootstrapSuperAdmin ? { role: "SUPER_ADMIN" as const } : {}),
  };
  // Org sync can pre-register users by email before their first sign-in
  // (placeholder agenticSub); adopt that row instead of creating a duplicate.
  const existing =
    (await db.user.findUnique({ where: { agenticSub: claims.sub } })) ??
    (await db.user.findUnique({ where: { email: claims.email } }));
  const user = existing
    ? await db.user.update({ where: { id: existing.id }, data })
    : await db.user.create({
        data: { ...data, role: bootstrapSuperAdmin ? "SUPER_ADMIN" : "LEARNER" },
      });

  const session = await getSession();
  session.userId = user.id;
  session.email = user.email;
  session.name = user.name ?? undefined;
  session.role = isRole(user.role) ? user.role : "LEARNER";
  session.isAdmin = undefined;
  session.oauthState = undefined;
  session.oauthVerifier = undefined;
  await session.save();
  return user;
}

export async function devSignIn() {
  if (!config.devAuth) throw new Error("Dev auth is not enabled");
  return signIn({
    sub: `dev-${config.devUserEmail}`,
    email: config.devUserEmail,
    name: "Dev User",
  });
}
