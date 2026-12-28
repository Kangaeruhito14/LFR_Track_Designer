/** The line at the bottom: where the pointer is, what snaps, how far in the view is, and how long the track is. */
import { formatDistance, formatLength, toUnit, trimNumber } from '@/core/units';
import { IconButton } from '@/ui/Button';
import { explain } from '@/ui/tips';
import { runCommand, useCommand } from '../commands/table';
import { useAnalysis } from '../state/analysis';
import { changeSettings, useStudio, useUnit, zoomBy } from '../state/store';
import { TRUE_SIZE } from '../canvas/view';
import { TOOLS } from '../tools';
import { NumberField } from '../ui/controls';

function Pointer() {
  const pointer = useStudio((s) => s.pointer);
  const unit = useUnit();
  const show = (mm: number) => trimNumber(toUnit(mm, unit), unit === 'mm' ? 0 : 1);
  return <span className="status-at">{pointer && <>x <b>{show(pointer.x)}</b> y <b>{show(pointer.y)}</b> {unit}</>}</span>;
}

export function StatusBar() {
  const scale = useStudio((s) => s.view.scale);
  const gridMm = useStudio((s) => s.settings.gridMm);
  const grid = useCommand('snapToGrid');
  const things = useCommand('snapToThings');
  const shown = useCommand('showGrid');
  const unit = useUnit();
  const facts = useAnalysis((s) => s.result?.facts);
  const tool = useStudio((s) => s.tool);
  return (
    <footer className="status">
      <Pointer />
      <span className="status-hint status-wide">{TOOLS[tool].hint}</span>
      <span className="status-gap" />
      {facts && facts.inkMm > 0 && (
        <span className="status-facts" {...explain(facts.routeMm ? 'From start to finish, or once round' : 'All lines together', 'above')}>
          {facts.routeMm ? (facts.lap ? 'Lap ' : 'Route ') : 'Line '}<b>{formatDistance(facts.routeMm ?? facts.inkMm)}</b>
        </span>
      )}
      <span className="status-group">
        <IconButton icon="grid" size={16} label="Show the grid" pressed={shown.checked} tip="above" onClick={() => runCommand('showGrid')} />
        <NumberField bare label="Grid size" value={gridMm} min={0.5} max={1000} step={unit === 'in' ? 25.4 / 4 : 5} onChange={(v) => changeSettings({ gridMm: v })} />
      </span>
      <span className="status-group">
        <button type="button" className="status-toggle" aria-pressed={grid.checked} {...explain('Snap to the grid. Hold Ctrl to switch snapping off', 'above')} onClick={() => runCommand('snapToGrid')}>Grid snap</button>
        <button type="button" className="status-toggle" aria-pressed={things.checked} {...explain('Snap to line ends, points and guides', 'above')} onClick={() => runCommand('snapToThings')}>Smart snap</button>
      </span>
      <span className="status-group">
        <IconButton icon="minus" size={16} label="Zoom out" keys="−" tip="above" onClick={() => zoomBy(0.8)} />
        <button type="button" className="status-zoom" {...explain(`Show the whole board. 1 px is ${formatLength(1 / scale, 'mm')}`, 'above')} onClick={() => runCommand('zoomFit')}>{Math.round((scale / TRUE_SIZE) * 100)}%</button>
        <IconButton icon="plus" size={16} label="Zoom in" keys="+" tip="above" onClick={() => zoomBy(1.25)} />
      </span>
    </footer>
  );
}
