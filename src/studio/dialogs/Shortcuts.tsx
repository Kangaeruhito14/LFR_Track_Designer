/** Every key, taken from the command table, so the list is always right. */
import { showKeys } from '../commands/keys';
import { COMMANDS, type CommandId, commandOf, labelOf } from '../commands/table';
import { Dialog } from '../ui/Dialog';

const GROUPS = ['Tools', 'Edit', 'View', 'Arrange', 'Track', 'File', 'Help'];

const POINTER: readonly (readonly [string, string])[] = [
  ['Wheel', 'Move the view up and down. With Shift: sideways'], ['Ctrl + wheel, or pinch', 'Zoom at the pointer'], ['Space and drag, or middle button', 'Move the view with any tool'],
  ['Shift and drag', 'Move straight across or straight down'], ['Alt and drag', 'Leave a copy behind'], ['Ctrl while dragging', 'Switch snapping off'], ['Click again', 'Select what lies underneath'],
  ['Double-click a line', 'Edit its points'], ['Drag out of a ruler', 'Make a guide'], ['Arrow keys', 'Move by 1 mm. With Shift: by one grid step'],
];

export function Shortcuts() {
  const ids = Object.keys(COMMANDS) as CommandId[];
  return (
    <Dialog title="Keyboard and mouse" size="large">
      <div className="shortcuts">
        {GROUPS.map((group) => {
          const list = ids.filter((id) => commandOf(id).group === group && commandOf(id).keys);
          return list.length > 0 && (
            <section key={group}>
              <h3>{group}</h3>
              <dl>{list.map((id) => <div key={id}><dt>{labelOf(id).replace('…', '')}</dt><dd>{commandOf(id).keys!.slice(0, 2).map((k) => <kbd key={k}>{showKeys(k)}</kbd>)}</dd></div>)}</dl>
            </section>
          );
        })}
        <section>
          <h3>Mouse and touch</h3>
          <dl className="wide">{POINTER.map(([how, what]) => <div key={how}><dt>{what}</dt><dd><kbd>{how}</kbd></dd></div>)}</dl>
        </section>
      </div>
    </Dialog>
  );
}
