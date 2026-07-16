import { NextRequest, NextResponse } from "next/server";
import { exchangeCode, verifyAccessToken } from "@/lib/agentic-auth";
import { getSession } from "@/lib/session";
import { signIn } from "@/lib/auth";
import { config } from "@/lib/config";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const error = req.nextUrl.searchParams.get("error");

  const session = await getSession();
  const expectedState = session.oauthState;
  const verifier = session.oauthVerifier;

  if (error || !code || !state || state !== expectedState || !verifier) {
    return NextResponse.redirect(
      `${config.appOrigin}/?auth_error=${encodeURIComponent(error ?? "invalid state")}`,
    );
  }

  try {
    const tokens = await exchangeCode(code, verifier);
    const claims = await verifyAccessToken(tokens.access_token);
    await signIn(claims);
    return NextResponse.redirect(config.appOrigin);
  } catch (e) {
    console.error("[auth] callback failed:", e);
    return NextResponse.redirect(
      `${config.appOrigin}/?auth_error=${encodeURIComponent("sign-in failed")}`,
    );
  }
}
