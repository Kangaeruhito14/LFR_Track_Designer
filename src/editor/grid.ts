/**
 * Grid & Ruler — Canvas grid rendering and snapping utilities
 */

export interface GridConfig {
  size: number;
  visible: boolean;
  snapEnabled: boolean;
  color: string;
  majorEvery: number;
  majorColor: string;
  showRulers: boolean;
  unit: 'mm' | 'cm' | 'm' | 'inch';
}

export const DEFAULT_GRID: GridConfig = {
  size: 50,
  visible: true,
  snapEnabled: true,
  color: 'rgba(255, 255, 255, 0.03)',
  majorEvery: 5,
  majorColor: 'rgba(255, 255, 255, 0.06)',
  showRulers: true,
  unit: 'mm',
};

/**
 * Snap a coordinate to the nearest grid point
 */
export function snapToGrid(value: number, gridSize: number): number {
  return Math.round(value / gridSize) * gridSize;
}

/**
 * Snap an object's position to the grid
 */
export function snapObjectToGrid(obj: any, gridSize: number): void {
  obj.set({
    left: snapToGrid(obj.left || 0, gridSize),
    top: snapToGrid(obj.top || 0, gridSize),
  });
  obj.setCoords();
}

/**
 * Convert pixels to real-world units
 */
export function pxToUnit(px: number, scale: number, unit: string): string {
  const value = px / scale;
  switch (unit) {
    case 'mm': return `${value.toFixed(1)} mm`;
    case 'cm': return `${(value / 10).toFixed(2)} cm`;
    case 'm': return `${(value / 1000).toFixed(3)} m`;
    case 'inch': return `${(value / 25.4).toFixed(2)} in`;
    default: return `${value.toFixed(1)} px`;
  }
}

/**
 * Convert real-world units to pixels
 */
export function unitToPx(value: number, unit: string, scale: number): number {
  switch (unit) {
    case 'mm': return value * scale;
    case 'cm': return value * 10 * scale;
    case 'm': return value * 1000 * scale;
    case 'inch': return value * 25.4 * scale;
    default: return value;
  }
}

/**
 * Draw rulers on the canvas edges
 */
export function drawRuler(
  ctx: CanvasRenderingContext2D,
  width: number, height: number,
  gridSize: number, zoom: number,
  panX: number, panY: number,
  config: GridConfig
): void {
  const rulerSize = 20;
  const fontSize = 9;

  ctx.save();

  // Top ruler background
  ctx.fillStyle = 'rgba(10, 15, 28, 0.95)';
  ctx.fillRect(0, 0, width, rulerSize);

  // Left ruler background
  ctx.fillRect(0, 0, rulerSize, height);

  // Corner
  ctx.fillStyle = 'rgba(10, 15, 28, 1)';
  ctx.fillRect(0, 0, rulerSize, rulerSize);

  ctx.font = `${fontSize}px monospace`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;

  const step = gridSize * zoom;

  // Top ruler ticks
  const startX = ((panX % step) + step) % step;
  for (let x = startX; x < width; x += step) {
    const idx = Math.round((x - panX) / step);
    ctx.beginPath();
    ctx.moveTo(x, rulerSize);
    ctx.lineTo(x, idx % config.majorEvery === 0 ? rulerSize - 12 : rulerSize - 6);
    ctx.stroke();

    if (idx % config.majorEvery === 0) {
      const label = Math.round(idx * gridSize);
      ctx.fillText(String(label), x + 2, rulerSize - 4);
    }
  }

  // Left ruler ticks
  const startY = ((panY % step) + step) % step;
  for (let y = startY; y < height; y += step) {
    const idx = Math.round((y - panY) / step);
    ctx.beginPath();
    ctx.moveTo(rulerSize, y);
    ctx.lineTo(idx % config.majorEvery === 0 ? rulerSize - 12 : rulerSize - 6, y);
    ctx.stroke();

    if (idx % config.majorEvery === 0) {
      ctx.save();
      ctx.translate(rulerSize - 4, y + 2);
      ctx.rotate(-Math.PI / 2);
      const label = Math.round(idx * gridSize);
      ctx.fillText(String(label), 0, 0);
      ctx.restore();
    }
  }

  ctx.restore();
}
