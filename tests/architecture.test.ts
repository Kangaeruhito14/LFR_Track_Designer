/**
 * Rules about the code itself. docs/ARCHITECTURE.md explains them; this file makes them hold.
 *
 * If one of these fails, the code is in the wrong folder more often than the rule is wrong.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
const CODE = files('src').filter((f) => /\.(ts|tsx|astro|js|mjs|css)$/.test(f) && !f.includes('.test.') && !f.endsWith('.d.ts'));
const textOf = new Map(CODE.map((f) => [f, readFileSync(f, 'utf8')]));

interface Import { readonly from: string; readonly typeOnly: boolean; readonly file: string | null }

/** `./x`, `../x` and `@/x` as a file of ours, anything else as null. */
function resolve(from: string, importer: string): string | null {
  const base = from.startsWith('@/') ? join('src', from.slice(2)) : from.startsWith('.') ? normalize(join(dirname(importer), from)) : null;
  if (base === null) return null;
  const found = ['', '.ts', '.tsx', '/index.ts'].map((end) => base + end).find((p) => existsSync(p) && statSync(p).isFile());
  if (!found) throw new Error(`${importer} imports ${from}, which does not exist`);
  return found;
}

function importsOf(file: string): Import[] {
  const text = textOf.get(file) ?? '';
  const found = [
    ...text.matchAll(/(?:^\s*|<script>)(?:import|export)\s+(type\s)?(?:[\w$*{}\s,]+\sfrom\s+)?'([^'\n]+)'/gm),
    ...text.matchAll(/^@import\s+(type\s)?'([^'\n]+)'/gm),
    ...text.matchAll(/\bimport\((type\s)?'([^'\n]+)'\)/g),
    ...text.matchAll(/new URL\((type\s)?'([^'\n]+)', import\.meta\.url\)/g),
  ];
  return found.map(([, type, from]) => ({ from, typeOnly: Boolean(type), file: resolve(from, file) }));
}
const imports = new Map(CODE.map((f) => [f, importsOf(f)]));

const areaOf = (file: string): string => file.split('/')[1];

/** What each folder of src may use: other folders, and packages. Itself is always allowed. */
const MAY_USE: Readonly<Record<string, { readonly folders: readonly string[]; readonly packages: readonly string[] }>> = {
  // The track engine. It knows nothing about browsers, React or storage, and has no dependencies at all.
  core: { folders: [], packages: [] },
  templates: { folders: ['core'], packages: [] },
  storage: { folders: ['core'], packages: [] },
  platform: { folders: ['core'], packages: [] },
  config: { folders: [], packages: [] },
  styles: { folders: [], packages: [] },
  offline: { folders: [], packages: ['node:crypto', 'node:fs/promises', 'node:url'] },
  ui: { folders: [], packages: ['react', 'zustand'] },
  studio: { folders: ['core', 'templates', 'storage', 'platform', 'ui', 'config'], packages: ['react', 'zustand'] },
  tracks: { folders: ['core', 'storage', 'platform', 'ui'], packages: ['react', 'react-dom', 'zustand'] },
  site: { folders: ['core', 'templates', 'storage', 'ui', 'config', 'assets'], packages: ['astro:assets'] },
  layouts: { folders: ['site', 'offline', 'styles', 'config'], packages: [] },
  pages: { folders: ['core', 'templates', 'studio', 'tracks', 'site', 'layouts', 'config'], packages: ['astro'] },
};

describe('the folders of src', () => {
  it('use each other in one direction only', () => {
    const wrong = CODE.flatMap((file) => {
      const allowed = MAY_USE[areaOf(file)];
      if (!allowed) return [`${file} lies in a folder that this test does not know`];
      return importsOf(file).flatMap(({ from, file: target }) => {
        if (target === null) return allowed.packages.includes(from) || from.startsWith('@fontsource') ? [] : [`${file} uses the package ${from}`];
        const area = areaOf(target);
        return area === areaOf(file) || allowed.folders.includes(area) ? [] : [`${file} uses ${target}`];
      });
    });
    expect(wrong).toEqual([]);
  });

  it('contain no two files that need each other', () => {
    const circles: string[] = [];
    const done = new Set<string>();
    const walk = (file: string, trail: readonly string[]) => {
      if (trail.includes(file)) circles.push([...trail.slice(trail.indexOf(file)), file].join(' > '));
      else if (!done.has(file)) {
        for (const i of imports.get(file) ?? []) if (i.file && !i.typeOnly) walk(i.file, [...trail, file]);
        done.add(file);
      }
    };
    for (const file of CODE) walk(file, []);
    expect(circles).toEqual([]);
  });

  it('contain no file that nothing uses', () => {
    const used = new Set<string>();
    const reach = (file: string) => {
      if (used.has(file)) return;
      used.add(file);
      for (const i of imports.get(file) ?? []) if (i.file) reach(i.file);
    };
    // Everything starts at a page, or at the build.
    for (const file of CODE) if (file.startsWith('src/pages/')) reach(file);
    reach('src/offline/build.mjs');
    expect(CODE.filter((f) => !used.has(f))).toEqual([]);
  });

  it('contain no function that only a test uses', () => {
    const words = new Map<string, number>();
    for (const text of textOf.values()) for (const word of text.match(/[\w$]+/g) ?? []) words.set(word, (words.get(word) ?? 0) + 1);
    const names = CODE.filter((f) => !f.startsWith('src/pages/')).flatMap((f) =>
      [...textOf.get(f)!.matchAll(/^export (?:async )?(?:const|function\*?|class) ([\w$]+)/gm)].map((m) => ({ name: m[1], file: f })));
    expect(names.length).toBeGreaterThan(300);
    expect(names.filter(({ name }) => words.get(name) === 1).map(({ name, file }) => `${name} in ${file}`)).toEqual([]);
  });
});

describe('what leaves the browser', () => {
  /** Lines of the source, and of what is copied to the site as it is, that match. */
  const lines = (pattern: RegExp, except: readonly string[] = []) =>
    [...CODE, ...files('public').filter((f) => f.endsWith('.js'))].filter((f) => !except.includes(f)).flatMap((f) =>
      (textOf.get(f) ?? readFileSync(f, 'utf8')).split('\n').flatMap((text, i) => (pattern.test(text) ? [`${f}:${i + 1} ${text.trim()}`] : [])));

  it('is nothing: only the offline worker loads files, and those are the files of the site', () => {
    expect(lines(/\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection/, ['src/offline/worker.js'])).toEqual([]);
  });

  it('and nobody is recognised', () => {
    expect(lines(/document\.cookie|navigator\.userAgent\b|gtag|analytics\.|fingerprint/i)).toEqual([]);
  });

  it('text never becomes markup or code', () => {
    // The one exception shows drawings that the site itself has made while it was built.
    expect(lines(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(|set:html/, ['src/site/home/Parts.astro'])).toEqual([]);
  });

  it('links lead to the project and to the rulebooks only', () => {
    const hosts = new Set(CODE.flatMap((f) => [...textOf.get(f)!.matchAll(/https?:\/\/([\w.-]+)/g)].map((m) => m[1])));
    expect([...hosts].sort()).toEqual([
      'github.com', 'iiec.iubat.edu', 'junior.robocup.org', 'ntf.or.jp', 'robotex.international', 'www.robotchallenge.org.cn', 'www.w3.org',
    ]);
  });
});
