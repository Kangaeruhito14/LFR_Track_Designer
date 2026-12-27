/** Where there is no room beside the board, only one panel is open at a time. */
import { isNarrow, isPhone, onWidthChange } from '@/platform/screen';
import { get, set, useStudio } from './store';

export function startLayout(): () => void {
  const stopWidth = onWidthChange(() => {
    if (isNarrow() && get().side) set({ panel: null });
  });
  const stopStore = useStudio.subscribe((now, before) => {
    if (now.side && now.panel && isNarrow()) {
      set(now.panel !== before.panel && now.side === before.side ? { side: null } : { panel: null });
    } else if (now.tool !== before.tool && now.tool !== 'select' && now.side && isPhone()) {
      // Something was taken from the library: now the board matters.
      set({ side: null });
    }
  });
  return () => { stopWidth(); stopStore(); };
}
