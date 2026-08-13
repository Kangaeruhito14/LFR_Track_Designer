/**
 * Stripe API route — Handle checkout session creation
 * POST /api/stripe/checkout
 *
 * Creates a Stripe Checkout session for subscription plans
 */
export const prerender = false;

import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ request }) => {
  try {
    const { planId, userId, email, successUrl, cancelUrl } = await request.json();

    if (!planId || !userId || !email) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Stripe is not yet configured — return a helpful message
    const stripeKey = import.meta.env.STRIPE_SECRET_KEY;
    if (!stripeKey) {
      return new Response(JSON.stringify({
        error: 'Stripe is not configured. Set STRIPE_SECRET_KEY in your environment.',
        demo: true,
      }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Dynamic import to avoid build errors when Stripe isn't installed
    const stripe = new (await import('stripe')).default(stripeKey);

    // Look up the Stripe price ID from our plans table
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(
      import.meta.env.PUBLIC_SUPABASE_URL,
      import.meta.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const { data: plan } = await supabase
      .from('plans')
      .select('stripe_price_id_monthly, stripe_price_id_yearly, name')
      .eq('id', planId)
      .single();

    if (!plan || !plan.stripe_price_id_monthly) {
      return new Response(JSON.stringify({ error: 'Plan not found or Stripe price not configured' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const session = await stripe.checkout.sessions.create({
      customer_email: email,
      mode: 'subscription',
      line_items: [{ price: plan.stripe_price_id_monthly, quantity: 1 }],
      success_url: successUrl || `${import.meta.env.PUBLIC_APP_URL}/app?payment=success`,
      cancel_url: cancelUrl || `${import.meta.env.PUBLIC_APP_URL}/pricing?payment=cancelled`,
      metadata: { userId, planId },
      subscription_data: { metadata: { userId, planId } },
    });

    return new Response(JSON.stringify({ url: session.url }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
