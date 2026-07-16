import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/session";

export type GovernanceCaller = { kind: "admin"; identity: string } | { kind: "agent"; identity: string };

// Governance endpoints accept either an admin session (human in the app) or
// a bearer token (agents, e.g. a Agentic agent updating freshness). The token
// caller identity is recorded as "agent:<name>" via the optional
// X-Agent-Name header, defaulting to "agent:api".
export async function requireGovernanceCaller(req: NextRequest): Promise<GovernanceCaller | null> {
  const token = process.env.GOVERNANCE_API_TOKEN;
  const auth = req.headers.get("authorization");
  if (token && auth === `Bearer ${token}`) {
    const name = req.headers.get("x-agent-name")?.trim() || "api";
    return { kind: "agent", identity: `agent:${name}` };
  }
  const user = await requireUser();
  if (user?.isAdmin) {
    return { kind: "admin", identity: user.email ?? "admin" };
  }
  return null;
}
