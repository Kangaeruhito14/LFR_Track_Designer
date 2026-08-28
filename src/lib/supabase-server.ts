/**
 * Supabase server clients — for use in SSR routes and middleware
 *
 * Two very different clients live here, and the difference matters:
 *  - createRequestClient(accessToken) acts *as the caller*. RLS still applies.
 *  - getSupabaseAdmin() uses the service role key and bypasses RLS entirely.
 *
 * Both are created lazily so a missing key can never throw at import time —
 * src/middleware.ts imports this module on every request.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseServiceKey = import.meta.env.SUPABASE_SERVICE_ROLE_KEY;

/** Public project URL — safe to embed in a response, it already ships to the browser. */
export const supabaseUrl: string = import.meta.env.PUBLIC_SUPABASE_URL;

/** Public anon key — likewise public; RLS is what actually protects the data. */
export const supabaseAnonKey: string = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

/**
 * Project ref (e.g. 'eeuynsauxefgcbbfhyug') — the first label of the Supabase
 * hostname. supabase-js derives its storage key from exactly this value.
 */
export const SUPABASE_PROJECT_REF = (() => {
  try {
    return new URL(supabaseUrl).hostname.split('.')[0];
  } catch {
    return '';
  }
})();

/**
 * The key supabase-js uses for the persisted session: `sb-<ref>-auth-token`.
 * Long sessions are split across `<key>.0`, `<key>.1`, … because a single
 * cookie cannot exceed ~4KB.
 */
export const SUPABASE_AUTH_STORAGE_KEY = `sb-${SUPABASE_PROJECT_REF}-auth-token`;

/** False when the anon credentials are missing — callers must then fail closed. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

/**
 * Per-request client that acts as the caller.
 *
 * The access token travels as a bearer header, so PostgREST evaluates RLS as
 * that user and auth.getUser() checks the token against the Auth server rather
 * than trusting whatever the JWT claims about itself.
 */
export function createRequestClient(accessToken: string): SupabaseClient {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });
}

let adminClient: SupabaseClient | null = null;

/**
 * Service role client — bypasses RLS. Never hand its results straight to a
 * response without checking authorization first. Returns null when
 * SUPABASE_SERVICE_ROLE_KEY is not configured.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseServiceKey) return null;
  if (!adminClient) {
    adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClient;
}
