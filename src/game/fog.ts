/**
 * Pure 3-state Fog of War grid helper (0 = unexplored shroud, 1 = explored fog, 2 = visible).
 * Zero DOM/browser dependencies so it can be unit-tested directly with node:test.
 */
export interface VisionSource {
  x: number;
  y: number;
  radius: number;
}

export function createFogGrid(width: number, height: number): Uint8Array {
  return new Uint8Array(width * height);
}

export function updateFogGrid(
  grid: Uint8Array,
  width: number,
  height: number,
  sources: VisionSource[],
  revealAll = false
): boolean {
  const len = width * height;
  if (revealAll) {
    let changed = false;
    for (let i = 0; i < len; i++) {
      if (grid[i] !== 2) {
        grid[i] = 2;
        changed = true;
      }
    }
    return changed;
  }

  let changed = false;
  // Save previous state only via marking 2 -> 3 temporarily so we avoid heap allocations
  for (let i = 0; i < len; i++) {
    if (grid[i] === 2) grid[i] = 3;
  }

  for (let s = 0; s < sources.length; s++) {
    const src = sources[s];
    const r = Math.max(1, src.radius);
    const r2 = r * r;
    const minX = Math.max(0, Math.floor(src.x - r));
    const maxX = Math.min(width - 1, Math.ceil(src.x + r));
    const minY = Math.max(0, Math.floor(src.y - r));
    const maxY = Math.min(height - 1, Math.ceil(src.y + r));
    for (let ty = minY; ty <= maxY; ty++) {
      const dy = ty + 0.5 - src.y;
      const dy2 = dy * dy;
      const rowOff = ty * width;
      for (let tx = minX; tx <= maxX; tx++) {
        const dx = tx + 0.5 - src.x;
        if (dx * dx + dy2 <= r2) {
          const prev = grid[rowOff + tx];
          if (prev !== 2 && prev !== 3) changed = true;
          grid[rowOff + tx] = 2;
        }
      }
    }
  }

  // Remaining 3s were visible before and are no longer visible -> demote to explored (1)
  for (let i = 0; i < len; i++) {
    if (grid[i] === 3) {
      grid[i] = 1;
      changed = true;
    }
  }

  return changed;
}

export function getFogState(grid: Uint8Array, width: number, height: number, x: number, y: number): 0 | 1 | 2 {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= width || ty >= height) return 0;
  const v = grid[ty * width + tx];
  return v === 2 ? 2 : v === 1 ? 1 : 0;
}
