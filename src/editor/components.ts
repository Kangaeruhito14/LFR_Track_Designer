/**
 * Track Components — Smart track elements that understand robotics context
 *
 * Each component generates Fabric.js objects with semantic metadata
 * for track validation, export, and analysis.
 */

export interface TrackComponentConfig {
  trackWidth: number;
  strokeColor: string;
  fillColor: string;
}

const DEFAULT_CONFIG: TrackComponentConfig = {
  trackWidth: 20,
  strokeColor: '#000000',
  fillColor: 'transparent',
};

/**
 * Creates a straight track segment
 */
export async function createStraight(
  x: number, y: number, length: number, angle: number = 0,
  config: Partial<TrackComponentConfig> = {}
) {
  const { trackWidth, strokeColor } = { ...DEFAULT_CONFIG, ...config };
  const fabric = await import('fabric');

  const endX = x + length * Math.cos((angle * Math.PI) / 180);
  const endY = y + length * Math.sin((angle * Math.PI) / 180);

  const line = new fabric.Line([x, y, endX, endY], {
    stroke: strokeColor,
    strokeWidth: trackWidth / 5,
    strokeLineCap: 'round',
    name: 'Track Straight',
    data: { type: 'straight', length, angle },
  });

  return line;
}

/**
 * Creates a curved track segment (arc)
 */
export async function createArc(
  cx: number, cy: number, radius: number,
  startAngle: number, endAngle: number,
  config: Partial<TrackComponentConfig> = {}
) {
  const { trackWidth, strokeColor, fillColor } = { ...DEFAULT_CONFIG, ...config };
  const fabric = await import('fabric');

  // Generate arc path
  const startRad = (startAngle * Math.PI) / 180;
  const endRad = (endAngle * Math.PI) / 180;
  const startX = cx + radius * Math.cos(startRad);
  const startY = cy + radius * Math.sin(startRad);
  const endX = cx + radius * Math.cos(endRad);
  const endY = cy + radius * Math.sin(endRad);
  const largeArc = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
  const sweep = endAngle > startAngle ? 1 : 0;

  const pathStr = `M ${startX} ${startY} A ${radius} ${radius} 0 ${largeArc} ${sweep} ${endX} ${endY}`;

  const path = new fabric.Path(pathStr, {
    fill: fillColor,
    stroke: strokeColor,
    strokeWidth: trackWidth / 5,
    strokeLineCap: 'round',
    name: 'Track Arc',
    data: { type: 'arc', radius, startAngle, endAngle },
  });

  return path;
}

/**
 * Creates an S-curve track component
 */
export async function createSCurve(
  x: number, y: number, width: number, height: number,
  config: Partial<TrackComponentConfig> = {}
) {
  const { trackWidth, strokeColor, fillColor } = { ...DEFAULT_CONFIG, ...config };
  const fabric = await import('fabric');

  const halfW = width / 2;
  const halfH = height / 2;

  const pathStr = `M ${x} ${y} C ${x + halfW} ${y}, ${x + halfW} ${y + halfH}, ${x + width} ${y + halfH} C ${x + width + halfW} ${y + halfH}, ${x + width + halfW} ${y + height}, ${x + width * 2} ${y + height}`;

  const path = new fabric.Path(pathStr, {
    fill: fillColor,
    stroke: strokeColor,
    strokeWidth: trackWidth / 5,
    strokeLineCap: 'round',
    name: 'Track S-Curve',
    data: { type: 's-curve', width, height },
  });

  return path;
}

/**
 * Creates a U-turn track component
 */
export async function createUTurn(
  x: number, y: number, radius: number, direction: 'left' | 'right' = 'right',
  config: Partial<TrackComponentConfig> = {}
) {
  const { trackWidth, strokeColor, fillColor } = { ...DEFAULT_CONFIG, ...config };
  const fabric = await import('fabric');

  const sweep = direction === 'right' ? 1 : 0;
  const endX = x;
  const endY = y + radius * 2;

  const pathStr = `M ${x} ${y} A ${radius} ${radius} 0 1 ${sweep} ${endX} ${endY}`;

  const path = new fabric.Path(pathStr, {
    fill: fillColor,
    stroke: strokeColor,
    strokeWidth: trackWidth / 5,
    strokeLineCap: 'round',
    name: 'Track U-Turn',
    data: { type: 'u-turn', radius, direction },
  });

  return path;
}

/**
 * Creates a junction (T, Y, or X crossing)
 */
export async function createJunction(
  x: number, y: number, size: number,
  junctionType: 't' | 'y' | 'x' = 't',
  config: Partial<TrackComponentConfig> = {}
) {
  const { trackWidth, strokeColor } = { ...DEFAULT_CONFIG, ...config };
  const fabric = await import('fabric');

  const objects: any[] = [];
  const sw = trackWidth / 5;
  const half = size / 2;

  // Horizontal line (always present)
  objects.push(new fabric.Line([x - half, y, x + half, y], {
    stroke: strokeColor, strokeWidth: sw, strokeLineCap: 'round',
  }));

  if (junctionType === 't') {
    // Vertical line going down from center
    objects.push(new fabric.Line([x, y, x, y + half], {
      stroke: strokeColor, strokeWidth: sw, strokeLineCap: 'round',
    }));
  } else if (junctionType === 'y') {
    // Two diagonal lines going down
    objects.push(new fabric.Line([x, y, x - half * 0.7, y + half], {
      stroke: strokeColor, strokeWidth: sw, strokeLineCap: 'round',
    }));
    objects.push(new fabric.Line([x, y, x + half * 0.7, y + half], {
      stroke: strokeColor, strokeWidth: sw, strokeLineCap: 'round',
    }));
  } else if (junctionType === 'x') {
    // Vertical line through center
    objects.push(new fabric.Line([x, y - half, x, y + half], {
      stroke: strokeColor, strokeWidth: sw, strokeLineCap: 'round',
    }));
  }

  // Junction indicator circle
  objects.push(new fabric.Circle({
    left: x - 4, top: y - 4, radius: 4,
    fill: strokeColor, stroke: 'none',
  }));

  const group = new fabric.Group(objects, {
    left: x - half, top: y - half,
    name: `Track ${junctionType.toUpperCase()}-Junction`,
    data: { type: 'junction', junctionType, size },
  } as any);

  return group;
}

/**
 * Creates start/finish zone marker
 */
export async function createStartFinish(
  x: number, y: number, width: number, height: number,
  markerType: 'start' | 'finish' = 'start',
  config: Partial<TrackComponentConfig> = {}
) {
  const { strokeColor } = { ...DEFAULT_CONFIG, ...config };
  const fabric = await import('fabric');

  const isStart = markerType === 'start';
  const color = isStart ? '#10B981' : '#EF4444';

  const objects: any[] = [];

  // Dashed boundary rectangle
  objects.push(new fabric.Rect({
    left: 0, top: 0, width, height,
    fill: `${color}15`,
    stroke: color,
    strokeWidth: 2,
    strokeDashArray: [8, 4],
    rx: 4, ry: 4,
  }));

  // Label
  objects.push(new fabric.Text(isStart ? 'START' : 'FINISH', {
    left: width / 2, top: height / 2,
    fontSize: 14,
    fontFamily: 'Inter, sans-serif',
    fontWeight: 'bold',
    fill: color,
    textAlign: 'center',
    originX: 'center',
    originY: 'center',
  }));

  // Arrow indicator for start
  if (isStart) {
    objects.push(new fabric.Triangle({
      left: width - 20, top: height / 2 - 6,
      width: 12, height: 12,
      fill: color,
      angle: 90,
    }));
  }

  const group = new fabric.Group(objects, {
    left: x - width / 2, top: y - 20,
    name: `${markerType.charAt(0).toUpperCase() + markerType.slice(1)} Zone`,
    data: { type: 'marker', markerType, width, height },
  } as any);

  return group;
}

/**
 * Creates a checkpoint marker
 */
export async function createCheckpoint(
  x: number, y: number, width: number = 60,
  label: string = 'CP',
  config: Partial<TrackComponentConfig> = {}
) {
  const { strokeColor } = { ...DEFAULT_CONFIG, ...config };
  const fabric = await import('fabric');

  const line = new fabric.Line([0, 0, 0, width], {
    stroke: '#F59E0B',
    strokeWidth: 3,
    strokeDashArray: [6, 3],
  });

  const textObj = new fabric.Text(label, {
    left: 6, top: width / 2 - 6,
    fontSize: 10,
    fontFamily: 'Inter, sans-serif',
    fontWeight: 'bold',
    fill: '#F59E0B',
  });

  const group = new fabric.Group([line, textObj], {
    left: x - width / 2, top: y - 10,
    name: `Checkpoint ${label}`,
    data: { type: 'checkpoint', label, width },
  } as any);

  return group;
}

/**
 * Creates a gap/bridge marker on the track
 */
export async function createGap(
  x: number, y: number, gapWidth: number = 40,
  config: Partial<TrackComponentConfig> = {}
) {
  const fabric = await import('fabric');
  const length = 30;

  const line1 = new fabric.Line([0, 0, 0, length], {
    stroke: '#EF4444', strokeWidth: 2, strokeDashArray: [4, 2],
  });
  const line2 = new fabric.Line([gapWidth, 0, gapWidth, length], {
    stroke: '#EF4444', strokeWidth: 2, strokeDashArray: [4, 2],
  });

  const text = new fabric.Text('GAP', {
    left: gapWidth / 2, top: 12,
    fontSize: 8,
    fontFamily: 'Inter, sans-serif',
    fontWeight: 'bold',
    fill: '#EF4444',
    originX: 'center',
  });

  const group = new fabric.Group([line1, line2, text], {
    left: x, top: y - length / 2,
    name: 'Track Gap',
    data: { type: 'gap', gapWidth },
  } as any);

  return group;
}

/**
 * Creates a bridge/overpass indicator
 */
export async function createBridge(
  x: number, y: number,
  config: Partial<TrackComponentConfig> = {}
) {
  const fabric = await import('fabric');
  const length = 40;

  const line1 = new fabric.Line([0, 0, 0, length], {
    stroke: '#3b82f6', strokeWidth: 4,
  });
  const line2 = new fabric.Line([40, 0, 40, length], {
    stroke: '#3b82f6', strokeWidth: 4,
  });
  const centerLine = new fabric.Line([0, length/2, 40, length/2], {
    stroke: '#3b82f6', strokeWidth: 2, strokeDashArray: [4, 4],
  });

  const text = new fabric.Text('BRIDGE', {
    left: 20, top: length/2 - 12,
    fontSize: 8,
    fontFamily: 'Inter, sans-serif',
    fontWeight: 'bold',
    fill: '#3b82f6',
    originX: 'center',
  });

  const group = new fabric.Group([line1, line2, centerLine, text], {
    left: x - 20, top: y - length / 2,
    name: 'Bridge / Overpass',
    data: { type: 'bridge' },
  } as any);

  return group;
}
