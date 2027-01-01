// ============================================================================
// Noise lattice: the one texture every shader samples
// ============================================================================

/** Lattice side length. A power of two, so WebGL 1 can wrap it. */
export const LATTICE_SIZE = 256;

/** How far one step in z slides the lattice in x and y. */
export const LATTICE_Z_STEP: readonly [number, number] = [37, 17];

/** Integer hash of a cell index to a byte. */
function hashByte(index: number, channel: number): number {
  let h = Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 24;
}

/**
 * Build the RGBA lattice behind the GLSL `noise3`.
 *
 * It packs two independent random fields as (R, G) and (B, A). In each pair the
 * second channel is the first one shifted by LATTICE_Z_STEP, i.e. the next z
 * slice. A single bilinear fetch therefore returns both slices of both fields,
 * which makes one fetch worth two full trilinear 3D noise lookups.
 */
export function createNoiseLattice(size = LATTICE_SIZE): Uint8Array {
  const [dx, dy] = LATTICE_Z_STEP;
  const wrap = (x: number, y: number) => ((y + size) % size) * size + ((x + size) % size);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const here = wrap(x, y), next = wrap(x + dx, y + dy);
      data.set([hashByte(here, 0), hashByte(next, 0), hashByte(here, 1), hashByte(next, 1)], here * 4);
    }
  }
  return data;
}
