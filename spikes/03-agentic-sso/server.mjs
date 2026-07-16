// Spike 03 — Agentic SSO via browser redirect (OAuth 2.1 authorization code + PKCE)
// Zero framework: plain node http. `jose` verifies the access token JWT.
import http from 'node:http';
import crypto from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, decodeJwt } from 'jose';

const AGENTIC_BACKEND = process.env.AGENTIC_BACKEND || 'https://scio-prod-be.agentic.com';
const CLIENT_ID = process.env.AGENTIC_CLIENT_ID || 'Agentic_Technical__9bc076ac-7646-481b-b48e-0d3930e6a419';
const PORT = 3000;
const REDIRECT_URI = `http://localhost:${PORT}/auth/callback`;
const SCOPE = 'people';

const AUTHZ = `${AGENTIC_BACKEND}/oauth/authorize`;
const TOKEN = `${AGENTIC_BACKEND}/oauth/token`;
const JWKS = createRemoteJWKSet(new URL(`${AGENTIC_BACKEND}/api/oauth/jwks`));

// state -> pkce verifier (in-memory; fine for a spike)
const pending = new Map();

const b64url = (buf) => buf.toString('base64url');

function page(title, body) {
  return `<!doctype html><meta charset="utf-8"><title>${title}</title>
  <body style="font-family:system-ui;max-width:720px;margin:3rem auto;line-height:1.5">
  <h1>${title}</h1>${body}</body>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname === '/') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(page('Agentic Technical Academy — SSO spike',
      `<p>This demonstrates sign-in via a full browser redirect to Agentic's hosted UI.</p>
       <p><a href="/login" style="font-size:1.2rem">Sign in with Agentic →</a></p>`));
    return;
  }

  if (url.pathname === '/login') {
    const verifier = b64url(crypto.randomBytes(32));
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    const state = b64url(crypto.randomBytes(16));
    pending.set(state, verifier);
    const authUrl = new URL(AUTHZ);
    authUrl.search = new URLSearchParams({
      response_type: 'code',
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      scope: SCOPE,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    res.writeHead(302, { location: authUrl.toString() });
    res.end();
    return;
  }

  if (url.pathname === '/auth/callback') {
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const err = url.searchParams.get('error');
    const verifier = pending.get(state);
    pending.delete(state);
    if (err || !code || !verifier) {
      res.writeHead(400, { 'content-type': 'text/html' });
      res.end(page('Sign-in failed', `<pre>${err || 'missing code or unknown state'}</pre>`));
      return;
    }
    try {
      const tokenRes = await fetch(TOKEN, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: REDIRECT_URI,
          client_id: CLIENT_ID,
          code_verifier: verifier,
        }),
      });
      const tokens = await tokenRes.json();
      if (!tokenRes.ok) throw new Error(JSON.stringify(tokens));

      // Server-side verification of the access token against Agentic's JWKS.
      let claims, verified = false;
      try {
        ({ payload: claims } = await jwtVerify(tokens.access_token, JWKS, {
          issuer: `${AGENTIC_BACKEND}/oauth`,
        }));
        verified = true;
      } catch (e) {
        claims = decodeJwt(tokens.access_token); // show claims even if verify fails
        claims._verify_error = String(e);
      }

      console.log('TOKEN RESPONSE keys:', Object.keys(tokens));
      console.log('VERIFIED:', verified);
      console.log('CLAIMS:', JSON.stringify(claims, null, 2));

      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(page('Signed in ✔', `
        <p><b>Signature verified against Agentic JWKS:</b> ${verified ? '✅ yes' : '❌ NO'}</p>
        <p><b>Identity claims from access token:</b></p>
        <pre>${JSON.stringify(claims, null, 2)}</pre>
        <p><b>Token response fields:</b> ${Object.keys(tokens).join(', ')}
           (expires_in: ${tokens.expires_in ?? 'n/a'}s)</p>`));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'text/html' });
      res.end(page('Token exchange failed', `<pre>${String(e)}</pre>`));
    }
    return;
  }

  res.writeHead(404); res.end('not found');
});

server.listen(PORT, () => {
  console.log(`SSO spike running: http://localhost:${PORT}`);
});
