/** Pictures for the pages, drawn from real tracks and real print pages when the site is built. */
import { sceneToSvg } from '@/core/export/svg';
import { DEFAULT_PRINT } from '@/core/print/options';
import { pageToSvg } from '@/core/print/page';
import { planPrint } from '@/core/print/plan';
import { buildScene } from '@/core/scene/build';
import { TEMPLATES, findTemplate } from '@/templates';

/** The track that shows how pages are put together. It fits on ten pages of A4. */
const PRINTED = 'desk-track';

function printPages(): [string, () => string][] {
  const make = (index: number) => () => {
    const doc = findTemplate(PRINTED)!.build();
    const scene = buildScene(doc, { print: true });
    const { pages } = planPrint(doc, scene, { ...DEFAULT_PRINT, layout: 'tiles', paperId: 'a4' });
    return pageToSvg(pages[index], scene, { assets: {}, prefix: `print${index}` });
  };
  return [['print-map', make(0)], ['print-page-1', make(1)], ['print-page-2', make(2)]];
}

/** By name. The address is /pictures/<name>.svg */
export const PICTURES: ReadonlyMap<string, () => string> = new Map([
  ...TEMPLATES.map((t): [string, () => string] => [t.id, () => sceneToSvg(buildScene(t.build()), { title: t.name })]),
  ...printPages(),
]);
