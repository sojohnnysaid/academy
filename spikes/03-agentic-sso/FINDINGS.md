# Spike 03 — Findings: Agentic SSO via browser redirect

**Verdict: GO.** Verified end-to-end by a human on 2026-07-13 (real sign-in
through Agentic's hosted UI, identity claims confirmed).

## What worked

The Agentic instance has the **Agentic OAuth Authorization Server** enabled
(OAuth 2.1, metadata at
`https://scio-prod-be.agentic.com/.well-known/oauth-authorization-server`).
It delegates user authentication to the org's SSO IdP — so a plain
**authorization code + PKCE redirect flow** gives exactly the desired UX:
app redirects to Agentic → user signs in on Agentic/IdP UI → redirected back
with a code → server exchanges it for tokens.

- **Dynamic Client Registration works** (`POST /oauth/register`), no admin
  console step needed. Public client (`token_endpoint_auth_method: none`),
  PKCE S256. Caveat: DCR clients get a restricted scope set — requested
  `openid email people offline_access`, granted only `people`.
- **`people` scope is sufficient for identity.** The access token is a JWT
  containing `email` (e.g. john.yzaguirre@agentic.com) and a stable `sub`
  (e.g. `B47E4768FCB4736030A82C5224094CF2`) — use `sub` as the unique user
  key, `email` for display/allowlist.
- **Server-side verification works**: JWT signature verifies against
  `https://scio-prod-be.agentic.com/api/oauth/jwks`, issuer
  `https://scio-prod-be.agentic.com/oauth`, audience `agentic-api`.
- **Token lifetimes**: access token `expires_in` = 604800s (7 days); a
  `refresh_token` (with its own expiry) is issued even without
  `offline_access` being granted.

## Notes / gotchas

- No `id_token` (no `openid` scope granted to DCR clients) — identity comes
  from the access-token claims instead. Fine for our purposes.
- No display name claim in the token; if we want full names we can call the
  Client API `people` endpoints with the token, or just use the email.
- Redirect URIs must match exactly what was registered.
- For production, register a proper (static) client in the Agentic admin
  console rather than relying on a DCR spike client; that may also allow
  broader scopes if ever needed.

## Recommendation for the main build

Implement `/login` + `/auth/callback` exactly as in `server.mjs` (or with
`openid-client`), verify the JWT with `jose` against the JWKS, then upsert
the user by `sub` and set our own session cookie (iron-session). Store the
refresh token only if we later need to call Agentic APIs on the user's behalf.
