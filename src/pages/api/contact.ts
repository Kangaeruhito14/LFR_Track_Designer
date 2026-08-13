/**
 * Contact API — Server-side contact form handler
 * POST /api/contact
 *
 * Security: rate limiting, input sanitization, length validation
 */
export const prerender = false;

import type { APIRoute } from 'astro';

// Simple in-memory rate limiter (per server instance)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW = 15 * 60 * 1000; // 15 minutes

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return false;
  }

  entry.count++;
  return entry.count > RATE_LIMIT_MAX;
}

/** Strip HTML tags to prevent XSS in stored content */
function sanitize(str: string): string {
  return str.replace(/<[^>]*>/g, '').trim();
}

export const POST: APIRoute = async ({ request, clientAddress }) => {
  try {
    // Rate limiting
    const ip = clientAddress || request.headers.get('x-forwarded-for') || 'unknown';
    if (isRateLimited(ip)) {
      return new Response(JSON.stringify({ error: 'Too many requests. Please try again later.' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '900' },
      });
    }

    const body = await request.json();
    const { name, email, category, subject, message } = body;

    // Required fields
    if (!name || !email || !message) {
      return new Response(JSON.stringify({ error: 'Name, email, and message are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Type checks
    if (typeof name !== 'string' || typeof email !== 'string' || typeof message !== 'string') {
      return new Response(JSON.stringify({ error: 'Invalid input types' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Length validation
    if (name.length > 200 || email.length > 320 || message.length > 5000 || (subject && subject.length > 500)) {
      return new Response(JSON.stringify({ error: 'Input too long' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response(JSON.stringify({ error: 'Invalid email address' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Category whitelist
    const validCategories = ['general', 'support', 'sales', 'bug', 'feature', 'other'];
    const safeCategory = validCategories.includes(category) ? category : 'general';

    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(
      import.meta.env.PUBLIC_SUPABASE_URL,
      import.meta.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const { error } = await supabase.from('contact_messages').insert({
      name: sanitize(name).slice(0, 200),
      email: email.trim().toLowerCase().slice(0, 320),
      category: safeCategory,
      subject: subject ? sanitize(subject).slice(0, 500) : null,
      message: sanitize(message).slice(0, 5000),
    });

    if (error) {
      return new Response(JSON.stringify({ error: 'Failed to save message' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
