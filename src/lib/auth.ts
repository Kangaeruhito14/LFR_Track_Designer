/**
 * AuthGuard — Client-side authentication check for app pages
 * Redirects unauthenticated users to /login
 * Used as an inline script on prerendered app pages
 */
import { supabase } from './supabase';

export async function requireAuth(): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const returnTo = encodeURIComponent(window.location.pathname);
    window.location.href = `/login?redirect=${returnTo}`;
    return false;
  }
  return true;
}

export async function getUser() {
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function getUserProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  return { user, profile };
}

export async function signOut() {
  await supabase.auth.signOut();
  window.location.href = '/';
}
