/** The line at the bottom: where the pointer is, what snaps, how far in the view is, and how long the track is. */
import { formatDistance, formatLength, toUnit, trimNumber } from '@/core/units';
import { runCommand, useCommand } from '../commands/table';
import { useAnalysis } from '../state/analysis';
import { changeSettings, useDoc, useStudio, zoomBy } from '../state/store';
import { TRUE_SIZE } from '../canvas/view';
import { TOOLS } from '../tools';
import { IconButton, NumberField } from '../ui/controls';

function Pointer() {
  const pointer = useStudio((s) => s.pointer);
  const unit = useDoc().displayUnit;
  const show = (mm: number) => trimNumber(toUnit(mm, unit), unit === 'mm' ? 0 : 1);
  return <span className="status-at">{pointer ? <>x <b>{show(pointer.x)}</b> y <b>{show(pointer.y)}</b> {unit}</> : <span className="status-hint"><Hint /></span>}</span>;
}

function Hint() {
  const tool = useStudio((s) => s.tool);
  return <>{TOOLS[tool].hint}</>;
}

export function StatusBar() {
  const scale = useStudio((s) => s.view.scale);
  const gridMm = useStudio((s) => s.settings.gridMm);
  const grid = useCommand('snapToGrid');
  const things = useCommand('snapToThings');
  const shown = useCommand('showGrid');
  const unit = useDoc().displayUnit;
  const facts = useAnalysis((s) => s.result?.facts);
  return (
    <footer className="status">
      <Pointer />
      <span className="status-hint status-wide"><Hint /></span>
      <span className="status-gap" />
      {facts && facts.inkMm > 0 && (
        <span className="status-facts" title={facts.routeMm ? 'From start to finish, or once round' : 'All lines together'}>
          {facts.routeMm ? (facts.lap ? 'Lap ' : 'Route ') : 'Line '}<b>{formatDistance(facts.routeMm ?? facts.inkMm)}</b>
        </span>
      )}
      <span className="status-group">
        <IconButton icon="grid" size={16} label="Show the grid" pressed={shown.checked} tip="above" onClick={() => runCommand('showGrid')} />
        <NumberField bare label="Grid size" value={gridMm} min={0.5} max={1000} step={unit === 'in' ? 25.4 / 4 : 5} onChange={(v) => changeSettings({ gridMm: v })} />
      </span>
      <span className="status-group">
        <button type="button" className="status-toggle" aria-pressed={grid.checked} data-tip="Snap to the grid. Hold Ctrl to switch snapping off" data-tip-side="above" onClick={() => runCommand('snapToGrid')}>Grid snap</button>
        <button type="button" className="status-toggle" aria-pressed={things.checked} data-tip="Snap to line ends, points and guides" data-tip-side="above" onClick={() => runCommand('snapToThings')}>Smart snap</button>
      </span>
      <span className="status-group">
        <IconButton icon="minus" size={16} label="Zoom out" keys="−" tip="above" onClick={() => zoomBy(0.8)} />
        <button type="button" className="status-zoom" data-tip={`Show the whole board. 1 px is ${formatLength(1 / scale, 'mm')}`} data-tip-side="above" onClick={() => runCommand('zoomFit')}>{Math.round((scale / TRUE_SIZE) * 100)}%</button>
        <IconButton icon="plus" size={16} label="Zoom in" keys="+" tip="above" onClick={() => zoomBy(1.25)} />
      </span>
    </footer>
  );
}
