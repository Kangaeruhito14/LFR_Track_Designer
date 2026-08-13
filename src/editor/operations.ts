/**
 * Canvas Operations — Advanced manipulation utilities for the Fabric.js canvas
 *
 * Provides: copy, paste, duplicate, group, ungroup, lock, unlock,
 *           hide, show, align, distribute, flip, bring/send ordering
 */

let _clipboard: any = null;

/** Copy selected objects to internal clipboard */
export async function copy(canvas: any): Promise<boolean> {
  const active = canvas.getActiveObject();
  if (!active) return false;
  _clipboard = await active.clone();
  return true;
}

/** Paste from internal clipboard */
export async function paste(canvas: any): Promise<void> {
  if (!_clipboard) return;
  const cloned = await _clipboard.clone();
  canvas.discardActiveObject();

  cloned.set({ left: (cloned.left || 0) + 20, top: (cloned.top || 0) + 20, evented: true });

  if (cloned.type === 'activeselection') {
    cloned.canvas = canvas;
    cloned.forEachObject((obj: any) => canvas.add(obj));
    cloned.setCoords();
  } else {
    canvas.add(cloned);
  }

  _clipboard = await cloned.clone();
  canvas.setActiveObject(cloned);
  canvas.requestRenderAll();
}

/** Duplicate selected objects in place */
export async function duplicate(canvas: any): Promise<void> {
  const active = canvas.getActiveObject();
  if (!active) return;
  const cloned = await active.clone();
  cloned.set({ left: (cloned.left || 0) + 20, top: (cloned.top || 0) + 20 });

  if (cloned.type === 'activeselection') {
    cloned.canvas = canvas;
    cloned.forEachObject((obj: any) => canvas.add(obj));
  } else {
    canvas.add(cloned);
  }

  canvas.setActiveObject(cloned);
  canvas.requestRenderAll();
}

/** Group selected objects */
export function group(canvas: any): void {
  const active = canvas.getActiveObject();
  if (!active || active.type !== 'activeselection') return;

  const fabric = (window as any).fabric;
  if (!fabric) return;

  const objects = active.getObjects();
  canvas.discardActiveObject();
  objects.forEach((obj: any) => canvas.remove(obj));

  const grp = new fabric.Group(objects, { name: 'Group' });
  canvas.add(grp);
  canvas.setActiveObject(grp);
  canvas.requestRenderAll();
}

/** Ungroup a grouped object */
export function ungroup(canvas: any): void {
  const active = canvas.getActiveObject();
  if (!active || active.type !== 'group') return;

  const items = active.getObjects();
  canvas.remove(active);

  items.forEach((obj: any) => {
    canvas.add(obj);
  });

  canvas.requestRenderAll();
}

/** Lock selected objects (prevent moving/scaling/rotating) */
export function lock(canvas: any): void {
  const objects = canvas.getActiveObjects();
  objects.forEach((obj: any) => {
    obj.set({
      lockMovementX: true, lockMovementY: true,
      lockScalingX: true, lockScalingY: true,
      lockRotation: true, hasControls: false,
      selectable: true, evented: true,
    });
  });
  canvas.requestRenderAll();
}

/** Unlock selected objects */
export function unlock(canvas: any): void {
  const objects = canvas.getActiveObjects();
  objects.forEach((obj: any) => {
    obj.set({
      lockMovementX: false, lockMovementY: false,
      lockScalingX: false, lockScalingY: false,
      lockRotation: false, hasControls: true,
    });
  });
  canvas.requestRenderAll();
}

/** Toggle visibility of selected objects */
export function toggleVisibility(canvas: any): void {
  const objects = canvas.getActiveObjects();
  objects.forEach((obj: any) => {
    obj.set('visible', !obj.visible);
  });
  canvas.discardActiveObject();
  canvas.requestRenderAll();
}

/** Flip selected objects horizontally */
export function flipHorizontal(canvas: any): void {
  const active = canvas.getActiveObject();
  if (!active) return;
  active.set('flipX', !active.flipX);
  canvas.requestRenderAll();
}

/** Flip selected objects vertically */
export function flipVertical(canvas: any): void {
  const active = canvas.getActiveObject();
  if (!active) return;
  active.set('flipY', !active.flipY);
  canvas.requestRenderAll();
}

/** Rotate selected object by degrees */
export function rotate(canvas: any, degrees: number): void {
  const active = canvas.getActiveObject();
  if (!active) return;
  active.set('angle', ((active.angle || 0) + degrees) % 360);
  active.setCoords();
  canvas.requestRenderAll();
}

// ── Z-Order ─────────────────────────────────────

export function bringToFront(canvas: any): void {
  const active = canvas.getActiveObject();
  if (active) { canvas.bringObjectToFront(active); canvas.requestRenderAll(); }
}

export function sendToBack(canvas: any): void {
  const active = canvas.getActiveObject();
  if (active) { canvas.sendObjectToBack(active); canvas.requestRenderAll(); }
}

export function bringForward(canvas: any): void {
  const active = canvas.getActiveObject();
  if (active) { canvas.bringObjectForward(active); canvas.requestRenderAll(); }
}

export function sendBackward(canvas: any): void {
  const active = canvas.getActiveObject();
  if (active) { canvas.sendObjectBackwards(active); canvas.requestRenderAll(); }
}

// ── Alignment ───────────────────────────────────

type AlignType = 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom';

export function align(canvas: any, type: AlignType): void {
  const active = canvas.getActiveObject();
  if (!active) return;

  if (active.type === 'activeselection') {
    const objects = active.getObjects();
    const bounds = active.getBoundingRect();

    objects.forEach((obj: any) => {
      const objBounds = obj.getBoundingRect();

      switch (type) {
        case 'left':
          obj.set('left', (obj.left || 0) + (bounds.left - objBounds.left));
          break;
        case 'right':
          obj.set('left', (obj.left || 0) + (bounds.left + bounds.width - objBounds.left - objBounds.width));
          break;
        case 'center-h':
          obj.set('left', (obj.left || 0) + (bounds.left + bounds.width / 2 - objBounds.left - objBounds.width / 2));
          break;
        case 'top':
          obj.set('top', (obj.top || 0) + (bounds.top - objBounds.top));
          break;
        case 'bottom':
          obj.set('top', (obj.top || 0) + (bounds.top + bounds.height - objBounds.top - objBounds.height));
          break;
        case 'center-v':
          obj.set('top', (obj.top || 0) + (bounds.top + bounds.height / 2 - objBounds.top - objBounds.height / 2));
          break;
      }
      obj.setCoords();
    });
  } else {
    // Single object — align to canvas
    const cw = canvas.width || 800;
    const ch = canvas.height || 600;

    switch (type) {
      case 'left': active.set('left', 0); break;
      case 'right': active.set('left', cw - (active.width || 0) * (active.scaleX || 1)); break;
      case 'center-h': active.set('left', (cw - (active.width || 0) * (active.scaleX || 1)) / 2); break;
      case 'top': active.set('top', 0); break;
      case 'bottom': active.set('top', ch - (active.height || 0) * (active.scaleY || 1)); break;
      case 'center-v': active.set('top', (ch - (active.height || 0) * (active.scaleY || 1)) / 2); break;
    }
    active.setCoords();
  }

  canvas.requestRenderAll();
}

/** Distribute objects evenly */
export function distribute(canvas: any, axis: 'horizontal' | 'vertical'): void {
  const active = canvas.getActiveObject();
  if (!active || active.type !== 'activeselection') return;

  const objects = active.getObjects().slice();
  if (objects.length < 3) return;

  if (axis === 'horizontal') {
    objects.sort((a: any, b: any) => (a.left || 0) - (b.left || 0));
    const first = objects[0];
    const last = objects[objects.length - 1];
    const totalWidth = (last.left || 0) + (last.width || 0) * (last.scaleX || 1) - (first.left || 0);
    const objWidths = objects.reduce((sum: number, o: any) => sum + (o.width || 0) * (o.scaleX || 1), 0);
    const spacing = (totalWidth - objWidths) / (objects.length - 1);

    let currentX = first.left || 0;
    objects.forEach((obj: any) => {
      obj.set('left', currentX);
      obj.setCoords();
      currentX += (obj.width || 0) * (obj.scaleX || 1) + spacing;
    });
  } else {
    objects.sort((a: any, b: any) => (a.top || 0) - (b.top || 0));
    const first = objects[0];
    const last = objects[objects.length - 1];
    const totalHeight = (last.top || 0) + (last.height || 0) * (last.scaleY || 1) - (first.top || 0);
    const objHeights = objects.reduce((sum: number, o: any) => sum + (o.height || 0) * (o.scaleY || 1), 0);
    const spacing = (totalHeight - objHeights) / (objects.length - 1);

    let currentY = first.top || 0;
    objects.forEach((obj: any) => {
      obj.set('top', currentY);
      obj.setCoords();
      currentY += (obj.height || 0) * (obj.scaleY || 1) + spacing;
    });
  }

  canvas.requestRenderAll();
}

/** Select all objects */
export function selectAll(canvas: any): void {
  canvas.discardActiveObject();
  const objects = canvas.getObjects();
  if (objects.length === 0) return;

  const fabric = (window as any).fabric;
  if (fabric && fabric.ActiveSelection) {
    const sel = new fabric.ActiveSelection(objects, { canvas });
    canvas.setActiveObject(sel);
    canvas.requestRenderAll();
  }
}

/** Delete selected objects */
export function deleteSelected(canvas: any): void {
  const objects = canvas.getActiveObjects();
  if (objects.length === 0) return;
  objects.forEach((obj: any) => canvas.remove(obj));
  canvas.discardActiveObject();
  canvas.requestRenderAll();
}
