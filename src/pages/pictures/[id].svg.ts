/** Pictures of the templates, drawn from the tracks themselves when the site is built. */
import type { APIRoute, GetStaticPaths } from 'astro';
import { sceneToSvg } from '@/core/export/svg';
import { buildScene } from '@/core/scene/build';
import { TEMPLATES, findTemplate } from '@/templates';

export const getStaticPaths = (() => TEMPLATES.map(({ id }) => ({ params: { id } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const template = findTemplate(params.id ?? '');
  if (!template) return new Response(null, { status: 404 });
  return new Response(sceneToSvg(buildScene(template.build()), { title: template.name }), { headers: { 'Content-Type': 'image/svg+xml' } });
};
