/** Names and links used on more than one page. */
export const SITE = {
  name: 'TrackForge',
  tagline: 'Track designer for line-following robots',
  description:
    'Design line-follower competition tracks in real millimetres, check them against published rulebooks, test-drive them and print them at true size. No account, and nothing leaves your browser.',
  repository: 'https://github.com/Kangaeruhito14/LFR_Track_Designer',
  issues: 'https://github.com/Kangaeruhito14/LFR_Track_Designer/issues',
} as const;

export const NAV = [
  { label: 'Templates', href: '/templates/' },
  { label: 'Rulebooks', href: '/rulebooks/' },
  { label: 'Guide', href: '/guide/' },
  { label: 'My tracks', href: '/tracks/' },
] as const;
