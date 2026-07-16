export const ROLES = ["LEARNER", "ADMIN", "SUPER_ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const isRole = (v: string): v is Role => (ROLES as readonly string[]).includes(v);

/** Admins and super admins can access the admin console. */
export const isAdminRole = (role: string) => role === "ADMIN" || role === "SUPER_ADMIN";

export const ROLE_LABELS: Record<Role, string> = {
  LEARNER: "Learner",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super admin",
};
