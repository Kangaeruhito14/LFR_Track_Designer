/**
 * Export utilities — Handle track design exports in multiple formats
 */

/**
 * Export canvas as PNG with configurable resolution
 */
export function exportAsPNG(canvas: any, name: string, multiplier: number = 2): void {
  const dataUrl = canvas.toDataURL({
    format: 'png',
    quality: 1,
    multiplier,
  });
  downloadFile(dataUrl, `${name}.png`);
}

/**
 * Export canvas as SVG
 */
export function exportAsSVG(canvas: any, name: string): void {
  const svg = canvas.toSVG({
    suppressPreamble: false,
    viewBox: {
      x: 0,
      y: 0,
      width: canvas.width,
      height: canvas.height,
    },
  });
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  downloadFile(url, `${name}.svg`);
  URL.revokeObjectURL(url);
}

/**
 * Export canvas as JSON (for re-importing)
 */
export function exportAsJSON(canvas: any, name: string, projectMeta?: Record<string, any>): void {
  const data = {
    version: '1.0.0',
    generator: 'TrackForge',
    exportedAt: new Date().toISOString(),
    meta: projectMeta || {},
    canvas: canvas.toJSON(['name', 'data']),
  };
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  downloadFile(url, `${name}.trackforge.json`);
  URL.revokeObjectURL(url);
}

/**
 * Export as PDF (uses browser print with custom styling)
 */
export function exportAsPDF(canvas: any, name: string, multiplier: number = 2): void {
  const dataUrl = canvas.toDataURL({ format: 'png', quality: 1, multiplier });

  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>${name} — TrackForge Export</title>
      <style>
        @page { size: landscape; margin: 10mm; }
        body { margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #fff; }
        img { max-width: 100%; max-height: 100vh; object-fit: contain; }
        .meta { position: fixed; bottom: 10mm; right: 10mm; font-family: sans-serif; font-size: 8pt; color: #999; }
      </style>
    </head>
    <body>
      <img src="${dataUrl}" alt="${name}" />
      <div class="meta">
        ${name} — Exported from TrackForge on ${new Date().toLocaleDateString()}
      </div>
      <script>window.onload = () => { window.print(); setTimeout(() => window.close(), 500); }<\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * Import a TrackForge JSON file into the canvas
 */
export async function importFromJSON(canvas: any, file: File): Promise<boolean> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target?.result as string);
        const canvasData = data.canvas || data; // Support both wrapped and raw format
        canvas.loadFromJSON(canvasData, () => {
          canvas.renderAll();
          resolve(true);
        });
      } catch {
        resolve(false);
      }
    };
    reader.readAsText(file);
  });
}

/**
 * Generate a thumbnail from the canvas
 */
export function generateThumbnail(canvas: any, maxSize: number = 400): string {
  const ratio = Math.min(maxSize / (canvas.width || 800), maxSize / (canvas.height || 600));
  return canvas.toDataURL({
    format: 'png',
    quality: 0.8,
    multiplier: ratio,
  });
}

// ── Helpers ─────────────────────────────────────

function downloadFile(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
