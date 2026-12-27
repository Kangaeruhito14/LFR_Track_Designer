/** The tools, in one column on the left. On a phone they become a row at the bottom. */
import { set, useStudio } from '../state/store';
import { TOOLS, TOOL_BAR, switchTool } from '../tools';
import { IconButton } from '../ui/controls';

export function ToolStrip() {
  const tool = useStudio((s) => s.tool);
  const side = useStudio((s) => s.side);
  return (
    <nav className="tools" aria-label="Tools">
      {TOOL_BAR.map((id) => (
        <IconButton key={id} className="tool" icon={TOOLS[id].icon} size={20} label={TOOLS[id].name} keys={TOOLS[id].key} pressed={tool === id} tip="right" onClick={() => switchTool(id)} />
      ))}
      <span className="tools-gap" />
      <IconButton className="tool" icon="library" size={20} label="Library" pressed={side === 'library'} tip="right" onClick={() => set({ side: side === 'library' ? null : 'library' })} />
      <IconButton className="tool" icon="layers" size={20} label="Layers" pressed={side === 'layers'} tip="right" onClick={() => set({ side: side === 'layers' ? null : 'layers' })} />
    </nav>
  );
}
