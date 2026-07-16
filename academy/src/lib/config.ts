export const config = {
  agenticBackend: process.env.AGENTIC_BACKEND ?? "https://scio-prod-be.agentic.com",
  agenticClientId: process.env.AGENTIC_CLIENT_ID ?? "",
  appOrigin: process.env.APP_ORIGIN ?? "http://localhost:3000",
  sessionSecret: process.env.SESSION_SECRET ?? "",
  adminEmails: (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  badgeSvc: process.env.BADGE_SVC ?? "http://localhost:4848",
  devAuth: process.env.AUTH_MODE === "dev",
  // Course generation agent (Agentic Agent Builder). When token or agent id is
  // missing, generation falls back to a built-in mock spec.
  courseAgentToken: process.env.COURSE_AGENT_TOKEN ?? "",
  courseAgentId: process.env.COURSE_AGENT_ID ?? "",
  // Required for GLOBAL-scoped tokens: the email the agent runs as.
  courseAgentActAs: process.env.COURSE_AGENT_ACT_AS ?? "",
  // The agent may live on a different Agentic instance than SSO.
  courseAgentBackend:
    process.env.COURSE_AGENT_BACKEND ||
    process.env.AGENTIC_BACKEND ||
    "https://scio-prod-be.agentic.com",
  devUserEmail: process.env.DEV_USER_EMAIL ?? "dev@example.com",
};

export const isAdminEmail = (email: string) =>
  config.adminEmails.includes(email.toLowerCase());
