/**
 * TrackForge — Centralized Brand Configuration
 *
 * All brand-related values are defined here so nothing is hard-coded
 * into individual components. Change the brand name, tagline, or
 * colors from this single file.
 */

export const brand = {
  name: 'TrackForge',
  tagline: 'Design. Simulate. Compete.',
  taglineSecondary: 'The professional track designer for robotics teams.',
  description:
    'A professional online track designer built for LFR teams, robotics clubs, competition organizers, educators, and autonomous robotics enthusiasts.',
  url: 'https://trackforge.app',

  hero: {
    headline: 'Design Better Robotics Tracks. Faster.',
    supporting:
      'A professional online track designer built for LFR teams, robotics clubs, competition organizers, educators, and autonomous robotics enthusiasts.',
    ctaPrimary: 'Start Designing Free',
    ctaSecondary: 'Explore Templates',
  },

  finalCta: {
    headline: 'Your next competition track starts here.',
    supporting: 'Build it precisely. Test the layout. Export it. Improve it. Repeat.',
    ctaPrimary: 'Start Designing Free',
    ctaSecondary: 'Explore Track Templates',
  },

  social: {
    github: 'https://github.com/Kangaeruhito14/LFR_Track_Designer',
    twitter: '',
    discord: '',
  },
} as const;

/**
 * Design Tokens — Colors
 * Configurable through this file; consumed by Tailwind + CSS custom properties.
 */
export const colors = {
  primary: '#10B981',        // Emerald green
  primaryLight: '#34D399',
  primaryDark: '#059669',
  secondary: '#22D3EE',      // Cyan
  secondaryLight: '#67E8F9',
  secondaryDark: '#06B6D4',
  accent: '#8B5CF6',         // Violet (sparingly)

  // Dark theme
  dark: {
    bg: '#0B1220',
    bgElevated: '#111827',
    bgSurface: '#1F2937',
    bgHover: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    border: '#374151',
  },

  // Light theme
  light: {
    bg: '#F8FAFC',
    bgElevated: '#FFFFFF',
    bgSurface: '#F1F5F9',
    bgHover: '#E2E8F0',
    text: '#0F172A',
    textMuted: '#64748B',
    border: '#E2E8F0',
  },

  // Track-specific colors
  track: {
    line: '#000000',
    start: '#22C55E',
    finish: '#EF4444',
    measurement: '#3B82F6',
    obstacle: '#F97316',
    checkpoint: '#A855F7',
    bridge: '#6366F1',
    gap: '#EAB308',
  },
} as const;

/**
 * Navigation Links
 */
export const navLinks = {
  public: [
    { label: 'Product', href: '/features' },
    { label: 'Templates', href: '/templates' },
    { label: 'Resources', href: '/resources' },
    { label: 'Pricing', href: '/pricing' },
    { label: 'Community', href: '/designs' },
  ],
  auth: [
    { label: 'Dashboard', href: '/app' },
    { label: 'Projects', href: '/app/projects' },
    { label: 'Templates', href: '/app/templates' },
    { label: 'Community', href: '/app/community' },
  ],
  footer: {
    product: [
      { label: 'Features', href: '/features' },
      { label: 'Templates', href: '/templates' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'Roadmap', href: '/roadmap' },
    ],
    resources: [
      { label: 'Blog', href: '/blog' },
      { label: 'Documentation', href: '/docs' },
      { label: 'Guides', href: '/resources' },
      { label: 'FAQ', href: '/faq' },
    ],
    company: [
      { label: 'About', href: '/about' },
      { label: 'Contact', href: '/contact' },
      { label: 'Status', href: '/status' },
      { label: 'Security', href: '/security' },
    ],
    legal: [
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Cookie Policy', href: '/cookies' },
      { label: 'Acceptable Use', href: '/acceptable-use' },
      { label: 'Refund Policy', href: '/refund-policy' },
    ],
  },
} as const;

/**
 * SaaS Plan Definitions
 */
export const plans = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    interval: 'month' as const,
    description: 'Get started with basic track design',
    features: [
      'Up to 10 projects',
      'Basic templates',
      'Basic editor tools',
      'PNG export',
      'Basic dimensions',
      '50 MB storage',
    ],
    limits: { projects: 10, storageMb: 50 },
    cta: 'Get Started',
    highlighted: false,
  },
  {
    id: 'basic',
    name: 'Basic',
    price: 9,
    interval: 'month' as const,
    description: 'For growing robotics teams',
    features: [
      'Up to 100 projects',
      'Advanced templates',
      'SVG & PDF export',
      '1 GB storage',
      'Version history',
      'Priority support',
    ],
    limits: { projects: 100, storageMb: 1024 },
    cta: 'Start Basic',
    highlighted: false,
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 29,
    interval: 'month' as const,
    description: 'For serious competitors and designers',
    features: [
      'Unlimited projects',
      'All tools & components',
      'Advanced export formats',
      '10 GB storage',
      'AI-assisted features',
      'Simulation export',
      'Priority support',
    ],
    limits: { projects: -1, storageMb: 10240 },
    cta: 'Go Pro',
    highlighted: true,
  },
  {
    id: 'team',
    name: 'Team',
    price: 49,
    interval: 'month' as const,
    description: 'For clubs and organizations',
    features: [
      'Everything in Pro',
      'Shared workspaces',
      'Collaborative projects',
      'Team folders',
      'Role-based permissions',
      '50 GB storage',
    ],
    limits: { projects: -1, storageMb: 51200 },
    cta: 'Start Team Plan',
    highlighted: false,
  },
] as const;
