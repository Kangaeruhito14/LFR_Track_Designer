/** Every key in groups, for the window in the studio and for the guide. Read from the command table, so it is always right. */
import { COMMANDS, type CommandId, commandOf, labelOf } from './table';

const GROUPS = ['Tools', 'Edit', 'View', 'Arrange', 'Track', 'File', 'Help'];

export interface KeyGroup {
  readonly name: string;
  readonly items: readonly { readonly label: string; readonly keys: readonly string[] }[];
}

export function keyGroups(): KeyGroup[] {
  const ids = Object.keys(COMMANDS) as CommandId[];
  return GROUPS.map((name) => ({
    name,
    items: ids.flatMap((id) => {
      const { group, keys } = commandOf(id);
      return group === name && keys ? [{ label: labelOf(id).replace('…', ''), keys: keys.slice(0, 2) }] : [];
    }),
  })).filter((g) => g.items.length > 0);
}

/** What the mouse does, as [how, what]. */
export const POINTER: readonly (readonly [string, string])[] = [
  ['Wheel', 'Move the view up and down. With Shift: sideways'], ['Ctrl + wheel, or pinch', 'Zoom at the pointer'], ['Space and drag, or middle button', 'Move the view with any tool'],
  ['Shift and click', 'Select one more thing, or one less'], ['Drag from an empty place', 'Select with a frame'],
  ['Shift and drag', 'Move straight across or straight down'], ['Alt and drag', 'Leave a copy behind'], ['Ctrl while dragging', 'Switch snapping off'], ['Click again', 'Select what lies underneath'],
  ['Double-click a line', 'Edit its points'], ['Drag out of a ruler', 'Make a guide'], ['Arrow keys', 'Move by 1 mm. With Shift: by one grid step'],
];
