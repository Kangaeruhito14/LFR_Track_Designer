/**
 * Serves the built site the way a host does: pages by folder, 404.html for the rest, and the headers of _headers.
 * A test can switch it off, slow it down, or change a file on its way out.
 */
import { readFile } from 'node:fs/promises';
import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.pdf': 'application/pdf',
  '.dxf': 'image/vnd.dxf', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
};

interface Rule { readonly path: string; readonly headers: [name: string, value: string][] }

/** The rules of a _headers file: an address, and below it the headers, indented. */
function headerRules(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('/')) rules.push({ path: line.trim(), headers: [] });
    else if (line.startsWith('  ')) rules.at(-1)!.headers.push([line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]);
  }
  return rules;
}

const applies = (rule: Rule, path: string): boolean => (rule.path.endsWith('*') ? path.startsWith(rule.path.slice(0, -1)) : rule.path === path);

export interface Site {
  readonly address: string;
  /** Every address that was asked for, with whatever came behind the question mark. */
  readonly asked: string[];
  /** Milliseconds before every answer. */
  delay: number;
  /** Alters a file on its way out. */
  change: (path: string, content: Buffer) => Buffer | string;
  /** Like pulling the network cable. */
  stop(): Promise<void>;
  /** Answers again, on the same address, quickly and with the files as they are. */
  reset(): Promise<void>;
}

const unchanged: Site['change'] = (_path, content) => content;

export async function serve(root: string): Promise<Site> {
  const rules = headerRules(await readFile(join(root, '_headers'), 'utf8'));
  const read = (name: string): Promise<Buffer | null> => readFile(name).catch(() => null);
  let server: Server;
  let port = 0;

  const answer = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    site.asked.push(request.url!);
    const path = decodeURIComponent(new URL(request.url!, 'http://localhost').pathname);
    if (site.delay > 0) await new Promise((resolve) => setTimeout(resolve, site.delay));
    const file = join(root, normalize(path), path.endsWith('/') ? 'index.html' : '');
    let content = file.startsWith(root) ? await read(file) : null;
    // A page without the slash at the end: hosts lead to the right address.
    if (content === null && !path.endsWith('/') && (await read(join(file, 'index.html')))) {
      response.writeHead(308, { Location: `${path}/` }).end();
      return;
    }
    const found = content !== null;
    content ??= await read(join(root, '404.html'));
    for (const rule of rules) if (applies(rule, path)) for (const [name, value] of rule.headers) response.setHeader(name, value);
    response.writeHead(found ? 200 : 404, { 'Content-Type': found ? (TYPES[path.endsWith('/') ? '.html' : extname(file)] ?? 'application/octet-stream') : TYPES['.html'] });
    response.end(site.change(path, content!));
  };
  const start = (): Promise<void> => new Promise((resolve, reject) => {
    server = createServer((request, response) => void answer(request, response).catch(() => response.writeHead(500).end()));
    server.once('error', reject);
    server.listen(port, 'localhost', () => {
      port = (server.address() as AddressInfo).port;
      resolve();
    });
  });
  const site: Site = {
    get address() { return `http://localhost:${port}`; },
    asked: [],
    delay: 0,
    change: unchanged,
    stop: () => new Promise((resolve) => { server.close(() => resolve()); server.closeAllConnections(); }),
    async reset() {
      Object.assign(site, { delay: 0, change: unchanged });
      if (!server.listening) await start();
    },
  };
  await start();
  return site;
}
