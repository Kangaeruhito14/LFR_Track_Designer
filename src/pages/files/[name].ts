/** The ready files of the templates, for example /files/valley-run-a4.pdf. */
import type { APIRoute, GetStaticPaths } from 'astro';
import { allFiles } from '@/site/files';

const TYPES: Readonly<Record<string, string>> = { pdf: 'application/pdf', svg: 'image/svg+xml', dxf: 'application/dxf' };

export const getStaticPaths = (async () => (await allFiles()).map(({ name }) => ({ params: { name } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params: { name = '' } }) => {
  const file = (await allFiles()).find((f) => f.name === name);
  if (!file) return new Response(null, { status: 404 });
  return new Response(file.data, { headers: { 'Content-Type': TYPES[name.slice(name.lastIndexOf('.') + 1)] } });
};
