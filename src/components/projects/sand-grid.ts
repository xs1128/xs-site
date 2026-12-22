import type { LetterField } from './sand-mark';

export const STILL = 5;
export const LOOSE = 5;
// Steeper than this, sand slides.
const REPOSE = 0.6;

export interface SandGrid {
  columns: number;
  rows: number;
  cell: [number, number];
  // Per point: x, y, how far the letters bend the raked line there, and that
  // bend's two slopes.
  still: Float32Array;
  // Per point: height, how far the raking is wiped out, the height's two slopes,
  // and how often the grains there have been turned over.
  loose: Float32Array;
}

export function createSandGrid(width: number, height: number): SandGrid {
  // About 6px apart, and few enough for 16-bit indices on any screen.
  const step = Math.max(6, Math.sqrt((width * height) / 56000));
  const columns = Math.ceil(width / step) + 1;
  const rows = Math.ceil(height / step) + 1;
  const cell: [number, number] = [width / (columns - 1), height / (rows - 1)];
  const still = new Float32Array(columns * rows * STILL);
  for (let i = 0; i < columns * rows; i++) {
    still[i * STILL] = (i % columns) * cell[0];
    still[i * STILL + 1] = Math.floor(i / columns) * cell[1];
  }
  const loose = new Float32Array(columns * rows * LOOSE);
  return { columns, rows, cell, still, loose };
}

// Presses a round dent and piles what came out around it, mostly ahead of the
// way it moves. Sand is only moved: none is made or lost, away from the edges.
function dig(
  { columns, rows, cell, loose }: SandGrid,
  x: number,
  y: number,
  aheadX: number,
  aheadY: number,
  radius: number,
  depth: number,
) {
  const reach = radius * 1.9;
  const fromX = Math.max(0, Math.ceil((x - reach) / cell[0]));
  const toX = Math.min(columns - 1, Math.floor((x + reach) / cell[0]));
  const fromY = Math.max(0, Math.ceil((y - reach) / cell[1]));
  const toY = Math.min(rows - 1, Math.floor((y + reach) / cell[1]));
  const stamped = aheadX === 0 && aheadY === 0;
  const banks: number[] = [];
  let dug = 0;
  let total = 0;
  for (let row = fromY; row <= toY; row++)
    for (let column = fromX; column <= toX; column++) {
      const [dx, dy] = [column * cell[0] - x, row * cell[1] - y];
      const away = Math.hypot(dx, dy) / radius;
      const i = (row * columns + column) * LOOSE;
      if (away < 1.5)
        loose[i + 1] = Math.max(loose[i + 1], Math.min(1, (1.5 - away) / 0.5));
      if (away < 1) {
        const floor = -depth * (1 - away * away);
        const out = loose[i] - floor;
        if (out <= 0) continue;
        dug += out;
        loose[i] = floor;
        loose[i + 4] += out * 0.1;
      } else if (away < 1.9) {
        const ahead = (dx * aheadX + dy * aheadY) / (away * radius);
        const share =
          (1 - Math.abs(away - 1.4) / 0.5) *
          (stamped ? 1 : 0.3 + Math.max(0, ahead));
        if (share <= 0) continue;
        banks.push(i, share);
        total += share;
      }
    }
  if (!total) return;
  for (let b = 0; b < banks.length; b += 2) {
    const pile = (dug * banks[b + 1]) / total;
    loose[banks[b]] += pile;
    loose[banks[b] + 4] += pile * 0.1;
  }
}

// Drags a round tip through the sand from one place to another.
export function plough(
  grid: SandGrid,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  radius: number,
  depth: number,
) {
  const [dx, dy] = [toX - fromX, toY - fromY];
  const long = Math.hypot(dx, dy);
  const steps = Math.min(40, Math.max(1, Math.ceil(long / (radius * 0.35))));
  for (let step = 1; step <= steps; step++) {
    const t = step / steps;
    dig(
      grid,
      fromX + dx * t,
      fromY + dy * t,
      long ? dx / long : 0,
      long ? dy / long : 0,
      radius,
      depth,
    );
  }
}

// Lets steep piles slide.
export function slide({ columns, rows, cell, loose }: SandGrid) {
  for (const [step, span, lastColumn, lastRow] of [
    [LOOSE, cell[0], columns - 1, rows],
    [columns * LOOSE, cell[1], columns, rows - 1],
  ])
    for (let row = 0; row < lastRow; row++)
      for (let column = 0; column < lastColumn; column++) {
        const i = (row * columns + column) * LOOSE;
        const drop = loose[i] - loose[i + step];
        const extra = Math.abs(drop) - REPOSE * span;
        if (extra <= 0) continue;
        const moved = Math.sign(drop) * extra * 0.3;
        loose[i] -= moved;
        loose[i + step] += moved;
        loose[i + 4] += extra * 0.08;
        loose[i + step + 4] += extra * 0.08;
      }
}

// Levels the sand and rakes it again, a little at a time, and refreshes the
// slopes for the light. Returns false once it is flat.
export function settle(grid: SandGrid, keep: number) {
  const { columns, rows, cell, loose } = grid;
  let most = 0;
  for (let i = 0; i < loose.length; i += LOOSE) {
    loose[i] *= keep;
    loose[i + 1] *= keep;
    most = Math.max(most, Math.abs(loose[i]), loose[i + 1] * 8);
  }
  if (most < 0.08) {
    for (let i = 0; i < loose.length; i += LOOSE) loose.fill(0, i, i + 4);
    return false;
  }
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const i = (row * columns + column) * LOOSE;
      const left = column > 0 ? 1 : 0;
      const right = column < columns - 1 ? 1 : 0;
      const above = row > 0 ? 1 : 0;
      const below = row < rows - 1 ? 1 : 0;
      loose[i + 2] =
        (loose[i + right * LOOSE] - loose[i - left * LOOSE]) /
        ((left + right) * cell[0]);
      loose[i + 3] =
        (loose[i + below * columns * LOOSE] -
          loose[i - above * columns * LOOSE]) /
        ((above + below) * cell[1]);
    }
  return true;
}

// Parts the raked lines around the letters' places.
export function part(
  { still }: SandGrid,
  letters: { flow: LetterField['flow']; x: number; y: number }[],
  scale: number,
) {
  for (let i = 0; i < still.length; i += STILL) {
    still.fill(0, i + 2, i + STILL);
    for (const { flow, x, y } of letters) {
      const { columns, rows, cell, values } = flow;
      const u = (still[i] - x) / scale / cell + columns / 2 - 0.5;
      const v = (still[i + 1] - y) / scale / cell + rows / 2 - 0.5;
      if (u < 0 || v < 0 || u >= columns - 1 || v >= rows - 1) continue;
      const [column, row] = [Math.floor(u), Math.floor(v)];
      const [a, b] = [u - column, v - row];
      const at = (row * columns + column) * 3;
      const below = at + columns * 3;
      for (let field = 0; field < 3; field++)
        still[i + 2 + field] +=
          ((values[at + field] * (1 - a) + values[at + 3 + field] * a) *
            (1 - b) +
            (values[below + field] * (1 - a) + values[below + 3 + field] * a) *
              b) *
          (field ? 1 : scale);
    }
  }
}
