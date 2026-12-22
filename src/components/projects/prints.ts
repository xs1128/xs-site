import { TRAIL, type Mark } from './wanderer';

// What feet and the rolling stone press into the sand: a map of it from above.
// Only the few texels under each new mark travel to the graphics chip.
export const PRINTS = 1024;
const SCALE = PRINTS / TRAIL;
const SHAPES = {
  foot: { wide: 0.032, long: 0.062, deep: 255 },
  roll: { wide: 0.07, long: 0.05, deep: 128 },
};

export interface Patch {
  x: number;
  y: number;
  size: number;
  data: Uint8Array;
}

export function createPrints() {
  const map = new Uint8Array(PRINTS * PRINTS);
  return ({ kind, x, y, heading }: Mark): Patch => {
    const { wide, long, deep } = SHAPES[kind];
    const size = Math.ceil(Math.max(wide, long) * SCALE) * 2 + 3;
    const corner = (at: number) =>
      Math.min(
        PRINTS - size,
        Math.max(0, Math.round((at + TRAIL / 2) * SCALE - size / 2)),
      );
    const [left, top] = [corner(x), corner(y)];
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const data = new Uint8Array(size * size);
    for (let row = 0; row < size; row++)
      for (let column = 0; column < size; column++) {
        const dx = (left + column + 0.5) / SCALE - TRAIL / 2 - x;
        const dy = (top + row + 0.5) / SCALE - TRAIL / 2 - y;
        const out = Math.hypot(
          (dx * cos - dy * sin) / wide,
          (dx * sin + dy * cos) / long,
        );
        // One texel of soft edge.
        const inside = (1 - out) * Math.min(wide, long) * SCALE + 0.5;
        const at = (top + row) * PRINTS + left + column;
        map[at] = Math.max(map[at], deep * Math.min(1, Math.max(0, inside)));
        data[row * size + column] = map[at];
      }
    return { x: left, y: top, size, data };
  };
}
