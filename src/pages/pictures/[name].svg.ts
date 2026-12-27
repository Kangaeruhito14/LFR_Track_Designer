/** Drawings used on the pages, for example /pictures/valley-run.svg. */
import type { APIRoute, GetStaticPaths } from 'astro';
import { PICTURES } from '@/site/pictures';

export const getStaticPaths = (() => [...PICTURES.keys()].map((name) => ({ params: { name } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const draw = PICTURES.get(params.name ?? '');
  return draw ? new Response(draw(), { headers: { 'Content-Type': 'image/svg+xml' } }) : new Response(null, { status: 404 });
};
