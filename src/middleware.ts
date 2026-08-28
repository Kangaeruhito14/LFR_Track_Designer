/**
 * Middleware — the real server-side gate for /app/* and /admin/*
 *
 * Every page under /app is rendered on demand (`export const prerender = false`),
 * so this runs before any of that markup exists. Nothing here is trusted from the
 * client: the access token found in the Supabase cookie is *validated* against the
 * Auth server, and the admin role is read from the database with that same
 * validated token. Spec §60 (admin must not be reachable by knowing the URL) and
 * §145 (admin routes are server-authorized).
 *
 * The gate fails closed — any unexpected error ends in a redirect to /login.
 */
import { defineMiddleware } from 'astro:middleware';
import type { APIContext } from 'astro';
import {
  SUPABASE_AUTH_STORAGE_KEY,
  createRequestClient,
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
} from './lib/supabase-server';

/** Roles allowed through to /app/admin. */
const ADMIN_ROLES = new Set(['admin', 'super_admin']);

/** Supabase never splits a session across more than a handful of cookies. */
const MAX_COOKIE_CHUNKS = 8;

/** Cookies cap at ~4KB including the name; stay well under it. */
const CHUNK_SIZE = 3000;

/** Marker that says "the browser already tried to mirror its session" — loop guard. */
const BOOTSTRAP_PARAM = 'tf_auth';

/** Routes that require a signed-in user. */
function isProtectedPath(pathname: string): boolean {
  return (
    pathname === '/app' ||
    pathname.startsWith('/app/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

/** Routes that additionally require an admin role. */
function isAdminPath(pathname: string): boolean {
  return (
    pathname === '/app/admin' ||
    pathname.startsWith('/app/admin/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

/**
 * Reassemble the Supabase session cookie.
 * supabase-js stores it under `sb-<ref>-auth-token`; when the value is too big
 * for one cookie it is written as `sb-<ref>-auth-token.0`, `.1`, … in order.
 */
function readSessionCookie(context: APIContext): string | null {
  const single = context.cookies.get(SUPABASE_AUTH_STORAGE_KEY)?.value;
  if (single) return single;

  let joined = '';
  for (let i = 0; i < MAX_COOKIE_CHUNKS; i++) {
    const chunk = context.cookies.get(`${SUPABASE_AUTH_STORAGE_KEY}.${i}`)?.value;
    if (!chunk) break;
    joined += chunk;
  }
  return joined || null;
}

/** Decode the `base64-<base64url>` envelope that @supabase/ssr — and the handoff
 *  page below — use to keep a session cookie free of characters needing escapes. */
function decodeBase64Envelope(value: string): string | null {
  try {
    const binary = atob(value.slice(7).replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Pull the access token out of a stored session.
 * Handles both shapes in the wild: plain JSON (supabase-js) and the
 * `base64-…` envelope, either of which may still arrive URI-encoded.
 */
function extractAccessToken(raw: string): string | null {
  const candidates: string[] = [raw];

  if (raw.startsWith('base64-')) {
    const decoded = decodeBase64Envelope(raw);
    if (decoded) candidates.push(decoded);
  } else if (raw.includes('%')) {
    try {
      candidates.push(decodeURIComponent(raw));
    } catch {
      /* not URI-encoded after all */
    }
  }

  for (const candidate of candidates) {
    try {
      const session = JSON.parse(candidate);
      const token = session?.access_token ?? session?.currentSession?.access_token;
      if (typeof token === 'string' && token.length > 0) return token;
    } catch {
      /* try the next shape */
    }
  }
  return null;
}

/** Set-Cookie values that expire every chunk of the session cookie. */
function expiredSessionCookies(): string[] {
  const names = [SUPABASE_AUTH_STORAGE_KEY];
  for (let i = 0; i < MAX_COOKIE_CHUNKS; i++) {
    names.push(`${SUPABASE_AUTH_STORAGE_KEY}.${i}`);
  }
  return names.map((name) => `${name}=; Path=/; Max-Age=0; SameSite=Lax`);
}

/** The URL to come back to after signing in, with our own marker stripped. */
function returnTarget(url: URL): string {
  const clean = new URL(url);
  clean.searchParams.delete(BOOTSTRAP_PARAM);
  return `${clean.pathname}${clean.search}`;
}

function redirectTo(location: string, clearSession = false): Response {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store',
  });
  if (clearSession) {
    for (const cookie of expiredSessionCookies()) headers.append('Set-Cookie', cookie);
  }
  return new Response(null, { status: 302, headers });
}

function loginRedirect(url: URL, clearSession = false): Response {
  return redirectTo(`/login?next=${encodeURIComponent(returnTarget(url))}`, clearSession);
}

/** A top-level browser navigation, as opposed to curl/fetch/a subresource. */
function isBrowserNavigation(request: Request): boolean {
  return request.method === 'GET' && request.headers.get('sec-fetch-mode') === 'navigate';
}

/**
 * Session handoff.
 *
 * supabase-js persists the session in localStorage, which the server cannot see.
 * Rather than lock every real user out of the app, a browser navigation with no
 * usable cookie gets this one-shot page: it mirrors the existing localStorage
 * session into a cookie of the same name and reloads, or sends the user to
 * /login when there is no session to mirror. The token is no more exposed than
 * it already was — localStorage is equally readable by script.
 *
 * Once the browser client is switched to cookie storage this page stops being
 * reached at all, because the cookie will already be there.
 */
function sessionHandoffPage(url: URL): Response {
  const target = returnTarget(url);
  const script = `
(function () {
  var KEY = ${JSON.stringify(SUPABASE_AUTH_STORAGE_KEY)};
  var NEXT = ${JSON.stringify(target)};
  var API = ${JSON.stringify(supabaseUrl)};
  var ANON = ${JSON.stringify(supabaseAnonKey)};

  function toLogin() {
    window.location.replace('/login?next=' + encodeURIComponent(NEXT));
  }

  function mirror(json) {
    // base64url keeps the value free of characters that would need percent-escaping,
    // so a chunk boundary can never land in the middle of an escape sequence.
    var bytes = new TextEncoder().encode(json), binary = '';
    for (var b = 0; b < bytes.length; b++) binary += String.fromCharCode(bytes[b]);
    var value = 'base64-' + btoa(binary).replace(/\\+/g, '-').replace(/\\//g, '_');
    var attrs = '; Path=/; Max-Age=3600; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    try {
      document.cookie = KEY + '=; Path=/; Max-Age=0';
      for (var i = 0; i < ${MAX_COOKIE_CHUNKS}; i++) document.cookie = KEY + '.' + i + '=; Path=/; Max-Age=0';
      if (value.length <= ${CHUNK_SIZE}) {
        document.cookie = KEY + '=' + value + attrs;
      } else {
        for (var j = 0; j * ${CHUNK_SIZE} < value.length && j < ${MAX_COOKIE_CHUNKS}; j++) {
          document.cookie = KEY + '.' + j + '=' + value.slice(j * ${CHUNK_SIZE}, (j + 1) * ${CHUNK_SIZE}) + attrs;
        }
      }
    } catch (e) { /* cookies blocked — the guarded reload below ends at /login */ }
    window.location.replace(NEXT + (NEXT.indexOf('?') === -1 ? '?' : '&') + '${BOOTSTRAP_PARAM}=1');
  }

  var raw = null, session = null;
  try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = null; }
  try { session = raw ? JSON.parse(raw) : null; } catch (e) { session = null; }
  if (!session || !session.access_token) { toLogin(); return; }

  // Still valid — hand it straight over.
  if ((session.expires_at || 0) > Math.floor(Date.now() / 1000) + 30) { mirror(raw); return; }

  // Expired. supabase-js only auto-refreshes once a page is running, and the gate
  // runs first, so redeem the refresh token here instead of bouncing the user out.
  if (!session.refresh_token) { toLogin(); return; }
  fetch(API + '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON },
    body: JSON.stringify({ refresh_token: session.refresh_token })
  }).then(function (res) {
    return res.ok ? res.json() : null;
  }).then(function (fresh) {
    if (!fresh || !fresh.access_token) { toLogin(); return; }
    var json = JSON.stringify(fresh);
    try { window.localStorage.setItem(KEY, json); } catch (e) {}
    mirror(json);
  }).catch(toLogin);
})();`.trim();

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Checking your session — TrackForge</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
         font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
         background: #F8FAFC; color: #0B1220; }
  @media (prefers-color-scheme: dark) { body { background: #0B1220; color: #F8FAFC; } }
  .box { text-align: center; }
  .dot { width: 2rem; height: 2rem; margin: 0 auto 1rem; border-radius: 9999px;
         border: 2px solid #10B981; border-top-color: transparent; animation: spin .8s linear infinite; }
  p { font-size: .875rem; opacity: .7; }
  a { color: #10B981; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .dot { animation: none; border-top-color: #22D3EE; } }
</style>
</head>
<body>
<div class="box">
  <div class="dot" role="status" aria-label="Checking your session"></div>
  <p>Checking your session…</p>
  <noscript><p>JavaScript is required to sign in. <a href="/login">Go to sign in</a>.</p></noscript>
</div>
<script>${script}</script>
</body>
</html>`;

  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  for (const cookie of expiredSessionCookies()) headers.append('Set-Cookie', cookie);
  return new Response(html, { status: 200, headers });
}

/**
 * Resolve and authorize the caller.
 * Returns a Response to short-circuit the request, or null to let it through
 * with context.locals populated.
 */
async function authorize(context: APIContext): Promise<Response | null> {
  const { url, request } = context;

  // No credentials means we cannot verify anyone — deny rather than guess.
  if (!isSupabaseConfigured) {
    console.error('[TrackForge] Supabase is not configured; refusing to serve /app.');
    return loginRedirect(url);
  }

  const bootstrapped = url.searchParams.get(BOOTSTRAP_PARAM) === '1';
  const rawSession = readSessionCookie(context);
  const accessToken = rawSession ? extractAccessToken(rawSession) : null;

  // Validate the token against Supabase Auth. A JWT's own claims are just
  // attacker-supplied JSON until the Auth server says the signature, the
  // expiry and the user still hold.
  let user = null;
  let client = null;
  if (accessToken) {
    client = createRequestClient(accessToken);
    const { data, error } = await client.auth.getUser(accessToken);
    if (!error && data.user) user = data.user;
  }

  if (!user) {
    // A browser may still hold a valid session in localStorage (supabase-js
    // does not write cookies). Give it exactly one chance to mirror it over.
    if (!bootstrapped && isBrowserNavigation(request)) {
      return sessionHandoffPage(url);
    }
    return loginRedirect(url, Boolean(rawSession));
  }

  // Authenticated via the handoff — drop the marker from the address bar.
  if (bootstrapped) {
    return redirectTo(returnTarget(url));
  }

  const { data: profile } = await client!
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const role = typeof profile?.role === 'string' ? profile.role : null;

  context.locals.user = user;
  context.locals.role = role;

  if (isAdminPath(url.pathname) && !(role && ADMIN_ROLES.has(role))) {
    return redirectTo('/app');
  }

  return null;
}

export const onRequest = defineMiddleware(async (context, next) => {
  // Declared for every route so Astro.locals is never a surprise.
  context.locals.user = null;
  context.locals.role = null;

  if (!isProtectedPath(context.url.pathname)) return next();

  let decision: Response | null;
  try {
    decision = await authorize(context);
  } catch (error) {
    // Fail closed: an outage or a bad response must never open the door.
    console.error('[TrackForge] Auth middleware failed; denying access.', error);
    return loginRedirect(context.url);
  }

  return decision ?? next();
});
