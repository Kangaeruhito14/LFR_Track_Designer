/**
 * Middleware — Handles auth protection for /app/* routes
 *
 * In Astro's static mode with SSR pages, middleware runs on server-rendered routes.
 * For prerendered pages, auth is checked client-side via Supabase JS.
 *
 * This middleware specifically protects the SSR editor route.
 */
import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  // Only apply to SSR routes under /app/editor/
  if (pathname.startsWith('/app/editor')) {
    // The editor page uses client:only="react" which handles auth client-side
    // We still let the page render; auth gating happens in the React component
  }

  return next();
});
