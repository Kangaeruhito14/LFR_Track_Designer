/** The menu at the pointer. It only lists what fits the thing under it. */
import { canvasElement } from '../canvas/pointer';
import { canFlip, chosen, looseChosen, sameKind } from '../commands/arrange';
import { get, set, useStudio } from '../state/store';
import { FloatingMenu, type MenuEntry } from '../ui/Menu';

const close = (): void => set({ menu: null });

export function ContextMenu() {
  const menu = useStudio((s) => s.menu);
  if (!menu) return null;
  // Nothing on the board can change while the menu is open, so one look is enough.
  const now = get();
  const elements = chosen(now);
  const inPoints = now.tool === 'points' && now.nodes.size > 0;
  const box = canvasElement()?.getBoundingClientRect();
  const has = (...types: string[]) => elements.some((e) => types.includes(e.type));
  const line: MenuEntry[] = [
    ...(has('path') ? (['reverse', 'close', 'round'] as const) : []), ...(has('component') ? (['convert'] as const) : []),
    ...(elements.length === 2 && has('path') ? (['join'] as const) : []), ...(inPoints ? (['split'] as const) : []),
  ];
  const entries: MenuEntry[] = elements.length === 0
    ? ['pasteHere', 'selectAll', '-', 'zoomFit', 'showGrid', 'showRulers', '-', 'board', 'showAll']
    : [
      'cut', 'copy', 'pasteHere', 'duplicate', 'delete', '-', ...(line.length > 0 ? [...line, '-' as const] : []),
      ...(looseChosen(now) > 0 ? (['turnRight', ...(canFlip(now) ? (['flipX', 'flipY'] as const) : []), '-'] as const) : []), 'front', 'back',
      ...(elements.length > 1 ? (['group'] as const) : []), ...(elements.some((e) => e.groupId) ? (['ungroup'] as const) : []), '-', 'lock', 'hide', 'zoomSelection', '-',
      ...(sameKind(now).length > elements.length ? (['selectSame'] as const) : []), 'keepPart',
    ];
  return <FloatingMenu x={menu.x + (box?.left ?? 0)} y={menu.y + (box?.top ?? 0)} entries={entries} label="Actions" onClose={close} />;
}
