/**
 * Upload generated templates to Supabase.
 *
 * Refuses to run unless every template passed validation, so the database
 * cannot end up holding a track the editor would reject.
 */
import fs from 'node:fs';
import path from 'node:path';

const file = path.join(process.cwd(), '.tmp', 'templates.json');
if (!fs.existsSync(file)) {
  console.error('No .tmp/templates.json — run `npm run templates:build` first.');
  process.exit(1);
}

const env = Object.fromEntries(
  fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const URL_ = env.PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) {
  console.error('PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env');
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const bad = Object.entries(data).filter(([, t]) => t.validation.errors.length > 0);
if (bad.length) {
  console.error(`${bad.length} template(s) have validation errors; refusing to upload.`);
  process.exit(1);
}

for (const [slug, t] of Object.entries(data)) {
  const res = await fetch(`${URL_}/rest/v1/templates?slug=eq.${slug}`, {
    method: 'PATCH',
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      design_json: t.design,
      approximate_size: `${t.arena.w / 1000}m x ${t.arena.h / 1000}m`,
      line_width: 20,
    }),
  });
  const body = await res.json();
  const n = Array.isArray(body) && body[0] ? (body[0].design_json?.objects?.length ?? 0) : 0;
  console.log(`  ${slug.padEnd(24)} ${res.ok ? `ok, ${n} objects` : `FAILED ${res.status}`}`);
}
