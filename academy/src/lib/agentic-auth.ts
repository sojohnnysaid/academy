// Agentic OAuth 2.1 (authorization code + PKCE) — flow verified in spike 03.
import { createRemoteJWKSet, jwtVerify } from "jose";
import { config } from "./config";

const jwks = createRemoteJWKSet(
  new URL(`${config.agenticBackend}/api/oauth/jwks`),
);

export function buildAuthorizeUrl(state: string, challenge: string) {
  const url = new URL(`${config.agenticBackend}/oauth/authorize`);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: config.agenticClientId,
    // must exactly match the redirect URI registered with the Agentic client
    redirect_uri: `${config.appOrigin}/auth/callback`,
    scope: "people",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

export async function exchangeCode(code: string, verifier: string) {
  const res = await fetch(`${config.agenticBackend}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: `${config.appOrigin}/auth/callback`,
      client_id: config.agenticClientId,
      code_verifier: verifier,
    }),
  });
  if (!res.ok) {
    throw new Error(`Token exchange failed: HTTP ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as { access_token: string; expires_in: number };
}

/** Verifies the access token against Agentic's JWKS; returns identity claims. */
export async function verifyAccessToken(accessToken: string) {
  const { payload } = await jwtVerify(accessToken, jwks, {
    issuer: `${config.agenticBackend}/oauth`,
    audience: "agentic-api",
  });
  const email = payload.email as string | undefined;
  const sub = payload.sub;
  if (!email || !sub) throw new Error("Token missing email/sub claims");
  return { sub, email };
}
