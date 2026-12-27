/**
 * Astro integration: writes /sw.js after every build, with the list of files that make up the site.
 * A new list gives a new version, and the browser then fetches everything once more.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

/** Not needed to work without a connection: downloads, large pictures, and files for machines. */
const LEAVE_OUT = [/^files\//, /\.(avif|webp|png)$/, /^robots\.txt$/, /^sitemap/, /^_headers$/, /^sw\.js$/, /^favicon\.ico$/];
/** Icons are small, and an installed site shows them. */
const KEEP = /^images\/(icon|apple)/;

/** Pages are asked for by their folder: guide/index.html is /guide/ */
const address = (file) => `/${file.replace(/(^|\/)index\.html$/, '$1')}`;

export function filesToStore(files) {
  return files.filter((f) => KEEP.test(f) || !LEAVE_OUT.some((rule) => rule.test(f))).sort();
}

export function offline() {
  return {
    name: 'trackforge-offline',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const entries = await readdir(root, { recursive: true, withFileTypes: true });
        const all = entries.filter((e) => e.isFile()).map((e) => `${e.parentPath}/${e.name}`.replaceAll('\\', '/').slice(root.length).replace(/^\//, ''));
        const files = filesToStore(all);
        const hash = createHash('sha256');
        let size = 0;
        for (const file of files) {
          const content = await readFile(`${root}/${file}`);
          hash.update(file).update(content);
          size += content.length;
        }
        const worker = await readFile(new URL('./worker.js', import.meta.url), 'utf8');
        hash.update(worker);
        const list = JSON.stringify(files.map(address));
        await writeFile(`${root}/sw.js`, worker.replace('__VERSION__', () => JSON.stringify(hash.digest('hex').slice(0, 12))).replace('__FILES__', () => list));
        logger.info(`${files.length} files (${(size / 1e6).toFixed(1)} MB) for use without a connection`);
      },
    },
  };
}
