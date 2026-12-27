/** All tools, with their names, keys and the one-line hint shown while each is active. */
import type { IconName } from '../ui/Icon';
import { get, set, type ToolId } from '../state/store';
import { calibrateTool } from './calibrate';
import { connectTool } from './connect';
import { penTool } from './pen';
import { placeTool } from './place';
import { pointsTool } from './points';
import { selectTool } from './select';
import { areaTool, handTool, measureTool, textTool } from './simple';
import { type Tool, overlay } from './tool';

export interface ToolInfo {
  readonly tool: Tool;
  readonly name: string;
  readonly key: string;
  readonly icon: IconName;
  readonly hint: string;
}

export const TOOLS: Readonly<Record<ToolId, ToolInfo>> = {
  select: { tool: selectTool, name: 'Select', key: 'V', icon: 'select', hint: 'Drag to move. Alt and drag to copy. Double-click a line to edit its points.' },
  points: { tool: pointsTool, name: 'Edit points', key: 'A', icon: 'points', hint: 'Drag the round dot in a corner to round it. Drag the diamond on a line to bend it. Double-click a line to add a point.' },
  pen: { tool: penTool, name: 'Draw line', key: 'P', icon: 'pen', hint: 'Click to add points. Shift keeps 15° steps. Type a number for an exact length. Enter finishes.' },
  connect: { tool: connectTool, name: 'Connect ends', key: 'C', icon: 'connect', hint: 'Click an open end, then another. Tab shows other ways round.' },
  area: { tool: areaTool, name: 'Draw area', key: 'B', icon: 'area', hint: 'Drag a block. Lines that run through it turn light.' },
  text: { tool: textTool, name: 'Text', key: 'T', icon: 'text', hint: 'Click where the text begins.' },
  measure: { tool: measureTool, name: 'Measure', key: 'M', icon: 'measure', hint: 'Drag from one point to another. The measurement stays on the notes layer and does not print.' },
  calibrate: { tool: calibrateTool, name: 'Set scale', key: '', icon: 'measure', hint: 'Drag along something in the photo whose real length you know.' },
  hand: { tool: handTool, name: 'Move view', key: 'H', icon: 'hand', hint: 'Drag to move the view. Holding the space bar does the same with any tool.' },
  place: { tool: placeTool, name: 'Place', key: '', icon: 'plus', hint: 'Click to place it. R turns it by 90°, Shift+R by 15°, F mirrors it. Hold Shift to place several.' },
};

/** The tools in the tool bar, in order. */
export const TOOL_BAR: readonly ToolId[] = ['select', 'points', 'pen', 'connect', 'area', 'text', 'measure', 'hand'];

export function switchTool(id: ToolId): void {
  const before = get().tool;
  if (before === id) return;
  TOOLS[before].tool.stop?.();
  overlay();
  set({ tool: id, ...(id === 'place' ? {} : { item: null }) });
}
