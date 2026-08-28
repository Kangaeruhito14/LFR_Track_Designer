/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /**
     * The signed-in Supabase user, validated server-side by src/middleware.ts.
     * Null on public routes and on any route the gate did not authorize.
     */
    user: import('@supabase/supabase-js').User | null;

    /**
     * Role from public.profiles — 'user' | 'creator' | 'moderator' | 'support'
     * | 'admin' | 'super_admin' (spec §11). Null when unauthenticated or unset.
     */
    role: string | null;
  }
}
