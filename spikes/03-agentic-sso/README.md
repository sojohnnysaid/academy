# Spike 03 — Agentic SSO (browser redirect flow)

**Question:** Can we sign users in by redirecting them to Agentic's hosted
sign-in UI in the browser, then get redirected back to our app with a
verifiable token that gives us their identity (email, name)?

Requirement: users authenticate on Agentic's own UI — no embedded widget or
credentials collected in our app. Standard redirect flow:

```
Academy "Sign in with Agentic" → redirect to Agentic sign-in UI
  → user authenticates on Agentic → redirect back to our callback URL
  → we exchange/verify the token server-side → set session cookie
```

## Instance details

- App URL: https://app.agentic.com/?qe=https%3A%2F%2Fscio-prod-be.agentic.com
- Backend: `https://scio-prod-be.agentic.com`

## Plan

1. Investigate what redirect-based auth Agentic supports for third-party apps
   against this backend — OAuth/OIDC endpoints, or the Web SDK's redirect
   sign-in mode — and what client registration/allowed-redirect-URI config is
   needed in the Agentic admin console.
2. Tiny Node server with `/login` (redirects to Agentic) and `/callback`
   (receives the redirect, verifies the token server-side, prints identity).
3. Confirm we can extract email + display name and how long tokens live.
4. `FINDINGS.md`: the exact flow that worked, required Agentic-side config,
   and the recommended library (e.g. openid-client if it's standard OIDC).

## Env

```
AGENTIC_BACKEND=https://scio-prod-be.agentic.com
APP_ORIGIN=http://localhost:3000
CALLBACK_PATH=/auth/callback
```
