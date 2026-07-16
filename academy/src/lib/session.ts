import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { config } from "./config";
import { isAdminRole, type Role } from "./roles";

export type SessionData = {
  userId?: string;
  email?: string;
  name?: string;
  role?: Role;
  // legacy sessions (pre-roles) carry this instead of `role`
  isAdmin?: boolean;
  // short-lived state during the OAuth redirect dance
  oauthState?: string;
  oauthVerifier?: string;
};

const sessionOptions: SessionOptions = {
  cookieName: "gta_session",
  password: config.sessionSecret,
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
  },
};

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions);
}

export async function requireUser() {
  const session = await getSession();
  if (!session.userId) return null;
  const role: Role = session.role ?? (session.isAdmin ? "SUPER_ADMIN" : "LEARNER");
  return {
    userId: session.userId,
    email: session.email!,
    name: session.name ?? null,
    role,
    isAdmin: isAdminRole(role),
    isSuperAdmin: role === "SUPER_ADMIN",
  };
}
