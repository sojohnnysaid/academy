import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { buildAuthorizeUrl } from "@/lib/agentic-auth";
import { getSession } from "@/lib/session";
import { config } from "@/lib/config";
import { devSignIn } from "@/lib/auth";

export async function GET() {
  if (config.devAuth) {
    await devSignIn();
    return NextResponse.redirect(config.appOrigin);
  }

  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const state = crypto.randomBytes(16).toString("base64url");

  const session = await getSession();
  session.oauthState = state;
  session.oauthVerifier = verifier;
  await session.save();

  return NextResponse.redirect(buildAuthorizeUrl(state, challenge));
}
