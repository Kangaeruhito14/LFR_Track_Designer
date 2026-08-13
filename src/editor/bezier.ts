/**
 * Advanced Track Intelligence - Bézier Node Editing Engine
 * 
 * Provides direct manipulation of fabric.Path control points.
 */
import * as fabric from 'fabric';

export interface BezierControlNode {
  type: 'anchor' | 'control';
  pathIndex: number;
  pointIndex: number; // For cubic bezier, which parameter pair (0, 1, 2)
  circle: fabric.Circle;
  line?: fabric.Line; // Line connecting control handle to anchor
}

const activeNodes = new Map<fabric.Path, BezierControlNode[]>();

/**
 * Enters Node Edit mode for a given path.
 */
export function enableNodeEditMode(path: fabric.Path, canvas: fabric.Canvas) {
  if (activeNodes.has(path)) return;

  path.hasBorders = false;
  path.hasControls = false;
  path.lockMovementX = true;
  path.lockMovementY = true;
  
  const nodes: BezierControlNode[] = [];
  const pathData = path.path;
  
  // Create a transformation matrix from path's local space to canvas space
  const m = path.calcTransformMatrix();
  
  // Fabric 6 uses .path as an array of path commands, e.g. [['M', x, y], ['C', x1, y1, x2, y2, x, y]]
  pathData.forEach((cmd, cmdIndex) => {
    const type = cmd[0];
    
    if (type === 'M' || type === 'L') {
      // Anchor point
      const pt = fabric.util.transformPoint(new fabric.Point(cmd[1] as number, cmd[2] as number), m);
      const circle = createAnchorNode(pt.x, pt.y);
      nodes.push({ type: 'anchor', pathIndex: cmdIndex, pointIndex: 0, circle });
      
      setupNodeEvents(circle, path, cmdIndex, 0, false, canvas, nodes);
      canvas.add(circle);
    } 
    else if (type === 'Q') {
      // Quadratic: cmd[1,2] is control, cmd[3,4] is anchor
      const ctrl = fabric.util.transformPoint(new fabric.Point(cmd[1] as number, cmd[2] as number), m);
      const anchor = fabric.util.transformPoint(new fabric.Point(cmd[3] as number, cmd[4] as number), m);
      
      const anchorNode = createAnchorNode(anchor.x, anchor.y);
      const ctrlNode = createControlNode(ctrl.x, ctrl.y);
      const line = createHandleLine(ctrl.x, ctrl.y, anchor.x, anchor.y);
      
      nodes.push({ type: 'anchor', pathIndex: cmdIndex, pointIndex: 1, circle: anchorNode });
      nodes.push({ type: 'control', pathIndex: cmdIndex, pointIndex: 0, circle: ctrlNode, line });
      
      setupNodeEvents(anchorNode, path, cmdIndex, 1, false, canvas, nodes);
      setupNodeEvents(ctrlNode, path, cmdIndex, 0, true, canvas, nodes, line, anchorNode);
      
      canvas.add(line, ctrlNode, anchorNode);
    }
    else if (type === 'C') {
      // Cubic: cmd[1,2] ctrl1, cmd[3,4] ctrl2, cmd[5,6] anchor
      const prevAnchorX = cmdIndex > 0 ? (pathData[cmdIndex - 1][pathData[cmdIndex - 1].length - 2] as number) : 0;
      const prevAnchorY = cmdIndex > 0 ? (pathData[cmdIndex - 1][pathData[cmdIndex - 1].length - 1] as number) : 0;
      const prevPt = fabric.util.transformPoint(new fabric.Point(prevAnchorX, prevAnchorY), m);
      
      const ctrl1 = fabric.util.transformPoint(new fabric.Point(cmd[1] as number, cmd[2] as number), m);
      const ctrl2 = fabric.util.transformPoint(new fabric.Point(cmd[3] as number, cmd[4] as number), m);
      const anchor = fabric.util.transformPoint(new fabric.Point(cmd[5] as number, cmd[6] as number), m);
      
      const anchorNode = createAnchorNode(anchor.x, anchor.y);
      
      const ctrl1Node = createControlNode(ctrl1.x, ctrl1.y);
      const line1 = createHandleLine(ctrl1.x, ctrl1.y, prevPt.x, prevPt.y);
      
      const ctrl2Node = createControlNode(ctrl2.x, ctrl2.y);
      const line2 = createHandleLine(ctrl2.x, ctrl2.y, anchor.x, anchor.y);
      
      nodes.push({ type: 'anchor', pathIndex: cmdIndex, pointIndex: 2, circle: anchorNode });
      nodes.push({ type: 'control', pathIndex: cmdIndex, pointIndex: 0, circle: ctrl1Node, line: line1 });
      nodes.push({ type: 'control', pathIndex: cmdIndex, pointIndex: 1, circle: ctrl2Node, line: line2 });
      
      setupNodeEvents(anchorNode, path, cmdIndex, 2, false, canvas, nodes);
      setupNodeEvents(ctrl1Node, path, cmdIndex, 0, true, canvas, nodes, line1); // line1 connects to previous anchor, complex to update lively here
      setupNodeEvents(ctrl2Node, path, cmdIndex, 1, true, canvas, nodes, line2, anchorNode);
      
      canvas.add(line1, line2, ctrl1Node, ctrl2Node, anchorNode);
    }
  });

  activeNodes.set(path, nodes);
  canvas.requestRenderAll();
}

/**
 * Exits Node Edit mode for a path.
 */
export function disableNodeEditMode(path: fabric.Path, canvas: fabric.Canvas) {
  const nodes = activeNodes.get(path);
  if (!nodes) return;

  nodes.forEach(node => {
    canvas.remove(node.circle);
    if (node.line) canvas.remove(node.line);
  });
  
  activeNodes.delete(path);
  path.hasBorders = true;
  path.hasControls = true;
  path.lockMovementX = false;
  path.lockMovementY = false;
  
  canvas.requestRenderAll();
}

// --- Internal Helpers ---

function createAnchorNode(x: number, y: number) {
  return new fabric.Circle({
    left: x, top: y,
    originX: 'center', originY: 'center',
    radius: 4,
    fill: '#ffffff',
    stroke: '#10b981',
    strokeWidth: 2,
    hasControls: false, hasBorders: false,
    hoverCursor: 'crosshair',
    data: { isNode: true }
  });
}

function createControlNode(x: number, y: number) {
  return new fabric.Circle({
    left: x, top: y,
    originX: 'center', originY: 'center',
    radius: 3,
    fill: '#f59e0b',
    hasControls: false, hasBorders: false,
    hoverCursor: 'pointer',
    data: { isNode: true }
  });
}

function createHandleLine(x1: number, y1: number, x2: number, y2: number) {
  return new fabric.Line([x1, y1, x2, y2], {
    stroke: '#f59e0b',
    strokeWidth: 1,
    strokeDashArray: [2, 2],
    selectable: false,
    evented: false
  });
}

function setupNodeEvents(
  circle: fabric.Circle,
  path: fabric.Path,
  pathIndex: number,
  pointIndex: number, // 0 = first param pair, 1 = second, 2 = third
  isControl: boolean,
  canvas: fabric.Canvas,
  allNodes: BezierControlNode[],
  line?: fabric.Line,
  linkedAnchor?: fabric.Circle
) {
  circle.on('moving', () => {
    const p = new fabric.Point(circle.left, circle.top);
    // Convert back to path's local space
    const inv = fabric.util.invertTransform(path.calcTransformMatrix());
    const local = fabric.util.transformPoint(p, inv);
    
    // Update path data
    const cmd = path.path[pathIndex];
    if (cmd) {
      // pointIndex dictates which array offset to update
      // e.g. pointIndex 0 => cmd[1], cmd[2]
      const offset = 1 + (pointIndex * 2);
      cmd[offset] = local.x;
      cmd[offset + 1] = local.y;
    }
    
    // If it's a control handle, update the visual line connecting to its anchor
    if (isControl && line && linkedAnchor) {
      line.set({ x1: circle.left, y1: circle.top, x2: linkedAnchor.left, y2: linkedAnchor.top });
    }
    
    // If it's an anchor, we should ideally move its attached control points 
    // and lines, but for simplicity we let the user move them independently 
    // or re-render. A full SVG editor would re-render the controls on anchor drag.
    
    // Force path to update
    path.setDimensions();
    path.setCoords();
    canvas.requestRenderAll();
  });
}
