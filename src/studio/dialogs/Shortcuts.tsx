/** The keys of the studio in one window. */
import { showKeys } from '../commands/keys';
import { POINTER, keyGroups } from '../commands/shortcut-list';
import { Dialog } from '../ui/Dialog';

export function Shortcuts() {
  return (
    <Dialog title="Keyboard and mouse" size="large">
      <div className="shortcuts">
        {keyGroups().map(({ name, items }) => (
          <section key={name}>
            <h3>{name}</h3>
            <dl>{items.map(({ label, keys }) => <div key={label}><dt>{label}</dt><dd>{keys.map((k) => <kbd key={k}>{showKeys(k)}</kbd>)}</dd></div>)}</dl>
          </section>
        ))}
        <section>
          <h3>Mouse and touch</h3>
          <dl className="wide">{POINTER.map(([how, what]) => <div key={how}><dt>{what}</dt><dd><kbd>{how}</kbd></dd></div>)}</dl>
        </section>
      </div>
    </Dialog>
  );
}
