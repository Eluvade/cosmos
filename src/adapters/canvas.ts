// ============================================================================
// Adapter: canvases on the main thread or in a worker
// ============================================================================

import type { Surface } from '../ports/renderer.js';

export function createCanvas(size: number): Surface {
  if (typeof document === 'undefined') return new OffscreenCanvas(size, size);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
}

/** Copy a surface onto a fresh 2D canvas that later draws will not overwrite. */
export function copyCanvas(source: Surface): Surface {
  const copy = createCanvas(source.width);
  const ctx = copy.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw new Error('Canvas 2D not supported');
  ctx.drawImage(source, 0, 0);
  return copy;
}
