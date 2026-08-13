/**
 * Supabase Client — Browser (Public)
 *
 * Uses the public anon key. Safe for frontend use.
 * RLS policies enforce security at the database level.
 */
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl) {
  console.warn(
    '[TrackForge] PUBLIC_SUPABASE_URL is not set. Supabase features will not work.'
  );
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  }
);

/**
 * Helper to get the currently authenticated user.
 */
export async function getCurrentUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error) {
    console.error('[TrackForge] Error getting user:', error.message);
    return null;
  }
  return user;
}

/**
 * Helper to get the current session.
 */
export async function getSession() {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error) {
    console.error('[TrackForge] Error getting session:', error.message);
    return null;
  }
  return session;
}
