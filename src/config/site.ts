/** Names and links used on more than one page. */
export const SITE = {
  name: 'TrackForge',
  tagline: 'Track designer for line-following robots',
  description:
    'Design line-follower competition tracks in real millimetres, check them against published rulebooks, test-drive them and print them at true size. No account, and nothing leaves your browser.',
  repository: 'https://github.com/Kangaeruhito14/LFR_Track_Designer',
  issues: 'https://github.com/Kangaeruhito14/LFR_Track_Designer/issues',
} as const;

export interface Link { readonly label: string; readonly href: string }

export const NAV: readonly Link[] = [
  { label: 'Templates', href: '/templates/' },
  { label: 'Rulebooks', href: '/rulebooks/' },
  { label: 'Guide', href: '/guide/' },
  { label: 'My tracks', href: '/tracks/' },
];

export const FOOTER: readonly { readonly title: string; readonly links: readonly Link[] }[] = [
  { title: 'Design', links: [{ label: 'Studio', href: '/studio/' }, { label: 'Templates', href: '/templates/' }, { label: 'My tracks', href: '/tracks/' }] },
  { title: 'Learn', links: [{ label: 'Guide', href: '/guide/' }, { label: 'Rulebooks', href: '/rulebooks/' }, { label: 'What is new', href: '/changelog/' }] },
  { title: 'About', links: [{ label: 'Privacy', href: '/privacy/' }, { label: 'Terms', href: '/terms/' }, { label: 'Source code', href: SITE.repository }, { label: 'Report a problem', href: SITE.issues }] },
];
