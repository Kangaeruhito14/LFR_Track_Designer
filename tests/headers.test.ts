/** The security headers are written down twice, for different hosts. They have to say the same. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

interface Rule { source: string; headers: { key: string; value: string }[] }

function fromHeaderFile(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('/')) rules.push({ source: line.trim(), headers: [] });
    else if (line.startsWith('  ')) {
      const at = line.indexOf(':');
      rules.at(-1)!.headers.push({ key: line.slice(0, at).trim(), value: line.slice(at + 1).trim() });
    }
  }
  return rules;
}

it('Vercel, Netlify and Cloudflare get the same headers', () => {
  const vercel = (JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: Rule[] }).headers.map((r) => ({ ...r, source: r.source.replace('(.*)', '*') }));
  expect(fromHeaderFile(readFileSync('public/_headers', 'utf8'))).toEqual(vercel);
});

it('no page can be shown inside another website', () => {
  expect(readFileSync('public/_headers', 'utf8')).toContain("Content-Security-Policy: frame-ancestors 'none'");
});
