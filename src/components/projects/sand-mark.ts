// The XS mark from the site icon, traced from public/icon.png. Outlines are flat
// x y pairs. Everything the shader needs is worked out from them once, in code:
// reading a 2D canvas back is noisy in browsers that block fingerprinting.
const OUTLINES = [
  '237.3 0.8 247.7 0 261.7 0.5 268.7 1.6 275.7 3.5 282.7 6.4 287.7 9.4 293.7 14.8 297.2 19.8 298.9 24.8 299.1 31.8 298.1 35.8 295.7 39.8 291.7 43.3 287.7 45.1 283.7 46.2 276.7 46.8 276.1 45.8 274.9 36.8 272.2 28.8 268.7 22.9 264.7 18.8 259.7 15.6 256.7 14.6 250.7 13.5 243.7 13.6 235.7 15.3 230.7 17.5 227.7 19.5 224.2 22.8 221.4 26.8 219.3 31.8 218.4 35.8 218.3 45.8 219.3 51.8 222.3 58.8 224.5 61.8 229.7 66.8 239.7 73.2 249.7 78.2 266.7 85.4 276.7 90.5 284.7 95.4 292.5 101.8 298 107.8 303.2 116.8 305.8 125.8 306.3 132.8 305.9 143.8 305 148.8 303.1 154.8 298.2 163.8 295.1 167.8 290.1 172.8 282.7 178.1 271.7 183.3 265.7 185.1 256.7 186.9 243.7 187.8 228.7 187.3 220.7 186.1 210.7 183 206.7 181.2 201.7 178.2 195.7 172.7 191.7 166.8 189.3 160.8 188.2 152.8 188.4 147.8 189.5 143.8 191.2 140.8 194.1 137.8 195.7 136.5 199.7 134.5 203.7 133.3 208.7 132.8 209.4 133.8 210.3 141.8 211.3 146.8 213.2 152.8 215.4 157.8 219.4 163.8 223.7 168.2 230.7 172.2 237.7 174.1 242.7 174.5 251.7 174.2 256.7 173.2 260.7 172 266.7 169.1 273.7 162.7 275.1 160.8 277.9 154.8 279 150.8 279.5 145.8 279 136.8 278 132.8 276 128.8 274.1 125.8 270.7 122.1 266.7 118.6 258.7 113.4 246.7 107.4 235.7 103 223.7 97.2 212.7 90.3 206.3 84.8 200.2 77.8 195.7 69.8 193.6 63.8 192.2 56.8 191.9 50.8 192.4 38.8 194.5 30.8 196.3 26.8 199.5 21.8 202.7 17.8 206.8 13.8 209.7 11.4 214.7 8.3 220.7 5.3 225.7 3.5',
  '4.2 2.8 4.7 2.5 76.7 2.5 77.2 3.8 77 13.8 76.7 14.1 69.7 14.4 64.7 16.3 62.5 18.8 62 20.8 62.1 23.8 63.3 27.8 66.3 33.8 90.7 72.1 116.7 33.6 120 26.8 120.9 23.8 121 19.8 120.1 17.8 118.7 16.3 113.7 14.5 106.3 13.8 106.2 3.8 106.7 2.5 162.7 2.5 163.1 2.8 163 13.8 155.7 14.5 150.7 16.4 147.7 18.3 142.2 23.8 135.3 32.8 98.9 84.8 99.5 86.8 145.3 159.8 151.7 167.2 156.7 171 161.7 173.2 168.7 173.8 169.3 174.8 169.3 184.8 168.7 185.3 152.7 185.3 96.7 185.3 96.2 184.8 96.2 174.8 96.7 173.8 104.7 173.2 108.7 172 112.1 168.8 112.9 165.8 112.8 163.8 112 160.8 108.9 154.8 79.7 108.6 50.2 150.8 46.5 157.8 45.2 161.8 44.9 164.8 45.1 167.8 45.5 168.8 47.7 171.2 52.7 173.1 60.7 173.8 61.7 174.8 61.7 184.8 60.7 185.3 0.7 185.3 0 184.8 0 174.8 0.7 173.8 8.7 173.1 11.7 172.1 16.7 169.2 21.7 164.3 28.9 154.8 71.1 95.8 71.1 94.8 40 44.8 30 28.8 25.7 22.8 22.7 19.8 17.7 16.4 12.7 14.6 4.1 13.8',
].map((outline) => outline.split(' ').map(Number));

export const MARK = { width: 306.3, height: 187.8 };

interface Letter {
  // Outline around the letter's own centre, and that centre from the mark's.
  outline: number[];
  x: number;
  y: number;
  width: number;
  height: number;
  // Points along its strokes. Each one digs when the letter is dragged.
  feet: number[][];
}

const FEET = [
  // prettier-ignore
  [[-60, -78], [-34, -40], [0, 0], [34, 40], [60, 78], [58, -78], [30, -36], [-32, 38], [-60, 78]],
  // prettier-ignore
  [[42, -58], [10, -82], [-30, -64], [-32, -30], [6, 2], [38, 32], [34, 68], [-4, 82], [-44, 62]],
];

// The X, then the S.
export const LETTERS: Letter[] = OUTLINES.map((outline) => {
  const [left, right, top, bottom] = [0, 0, 1, 1].map((axis, i) =>
    Math[i % 2 ? 'max' : 'min'](...outline.filter((_, at) => at % 2 === axis)),
  );
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  return {
    outline: outline.map((value, at) => value - (at % 2 ? y : x)),
    x: x - MARK.width / 2,
    y: y - MARK.height / 2,
    width: right - left,
    height: bottom - top,
  };
})
  .sort((a, b) => a.x - b.x)
  .map((letter, i) => ({ ...letter, feet: FEET[i] }));

// Across the rake's lines. The shader uses the same direction.
export const ACROSS = [0.208, 0.978];

const PAD = 72;
const TEXEL = 1.7;
const BEVEL = 19;
const CELL = 10;

// How much of each cell the letter covers, centred in the area.
function cover(
  { outline }: Letter,
  columns: number,
  rows: number,
  cell: number,
) {
  const cells = new Float32Array(columns * rows);
  const left = (-columns * cell) / 2;
  const top = (-rows * cell) / 2;
  const passes = 3;
  for (let pass = 0; pass < rows * passes; pass++) {
    const y = top + ((pass + 0.5) / passes) * cell;
    const hits: number[] = [];
    for (let i = 0; i < outline.length; i += 2) {
      const j = (i + 2) % outline.length;
      const [y1, y2] = [outline[i + 1], outline[j + 1]];
      if (y1 > y === y2 > y) continue;
      const along = (y - y1) / (y2 - y1);
      hits.push(outline[i] + (outline[j] - outline[i]) * along);
    }
    hits.sort((a, b) => a - b);
    const row = Math.floor(pass / passes) * columns;
    for (let i = 0; i < hits.length; i += 2) {
      const [from, to] = [(hits[i] - left) / cell, (hits[i + 1] - left) / cell];
      for (let x = Math.floor(from); x < to; x++)
        cells[row + x] += (Math.min(to, x + 1) - Math.max(from, x)) / passes;
    }
  }
  return cells;
}

// Two box blurs each way: close to a soft round one.
function blur(source: Float32Array, columns: number, radius: number) {
  const rows = source.length / columns;
  let from = source;
  for (const [count, length, step, next] of [
    [rows, columns, 1, columns],
    [columns, rows, columns, 1],
  ])
    for (let pass = 0; pass < 2; pass++) {
      const to = new Float32Array(source.length);
      for (let line = 0; line < count; line++) {
        const start = line * next;
        // The margins are empty, so what lies outside counts as nothing.
        let sum = 0;
        for (let i = 0; i < radius; i++) sum += from[start + i * step];
        for (let i = 0; i < length; i++) {
          if (i + radius < length) sum += from[start + (i + radius) * step];
          if (i > radius) sum -= from[start + (i - radius - 1) * step];
          to[start + i * step] = sum / (radius * 2 + 1);
        }
      }
      from = to;
    }
  return from;
}

// Exact distance to the outline for cells inside the letter, up to the bevel.
// Counting whole cells instead leaves the surface lumpy.
function depth({ outline }: Letter, covered: Float32Array, columns: number) {
  const rows = covered.length / columns;
  const left = (-columns * TEXEL) / 2;
  const top = (-rows * TEXEL) / 2;
  const nearest = new Float32Array(covered.length).fill(BEVEL * BEVEL);
  const clamp = (value: number, most: number) =>
    Math.max(0, Math.min(most, value));
  for (let i = 0; i < outline.length; i += 2) {
    const j = (i + 2) % outline.length;
    const [x1, y1, x2, y2] = [
      outline[i],
      outline[i + 1],
      outline[j],
      outline[j + 1],
    ];
    const [dx, dy] = [x2 - x1, y2 - y1];
    const long = dx * dx + dy * dy;
    const cell = (value: number, start: number, most: number) =>
      clamp(Math.round((value - start) / TEXEL), most);
    const fromX = cell(Math.min(x1, x2) - BEVEL, left, columns - 1);
    const toX = cell(Math.max(x1, x2) + BEVEL, left, columns - 1);
    const fromY = cell(Math.min(y1, y2) - BEVEL, top, rows - 1);
    const toY = cell(Math.max(y1, y2) + BEVEL, top, rows - 1);
    for (let row = fromY; row <= toY; row++)
      for (let column = fromX; column <= toX; column++) {
        const at = row * columns + column;
        if (covered[at] === 0) continue;
        const px = left + (column + 0.5) * TEXEL - x1;
        const py = top + (row + 0.5) * TEXEL - y1;
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / long));
        const [ox, oy] = [px - t * dx, py - t * dy];
        const away = ox * ox + oy * oy;
        if (away < nearest[at]) nearest[at] = away;
      }
  }
  return nearest.map((away, i) => (covered[i] < 0.5 ? 0 : Math.sqrt(away)));
}

// How far the rake's lines step aside. Solving for a smooth field that cancels
// them on the letter makes them part the way a stream parts around a stone.
function createFlow(letter: Letter) {
  const columns = Math.round((letter.width + 440) / CELL);
  const rows = Math.round((letter.height + 440) / CELL);
  const covered = cover(letter, columns, rows, CELL);
  const aside = new Float32Array(columns * rows);
  const place = (i: number) => [
    ((i % columns) + 0.5 - columns / 2) * CELL,
    (Math.floor(i / columns) + 0.5 - rows / 2) * CELL,
  ];
  covered.forEach((amount, i) => {
    const [x, y] = place(i);
    if (amount > 0.4) aside[i] = -(x * ACROSS[0] + y * ACROSS[1]);
  });
  for (let pass = 0; pass < 70; pass++)
    for (let y = 1; y < rows - 1; y++)
      for (let x = 1; x < columns - 1; x++) {
        const i = y * columns + x;
        if (covered[i] > 0.4) continue;
        const around =
          aside[i - 1] + aside[i + 1] + aside[i - columns] + aside[i + columns];
        aside[i] += (around / 4 - aside[i]) * 1.88;
      }
  // Fades out before the edge, so there is no seam.
  const fade = (t: number) => {
    const u = Math.max(0, Math.min(1, (1 - Math.abs(t)) / 0.45));
    return u * u * (3 - 2 * u);
  };
  const values = new Float32Array(columns * rows * 3);
  for (let i = 0; i < aside.length; i++) {
    const [x, y] = place(i);
    values[i * 3] =
      aside[i] *
      fade(x / ((columns / 2 - 1) * CELL)) *
      fade(y / ((rows / 2 - 1) * CELL));
  }
  for (let y = 1; y < rows - 1; y++)
    for (let x = 1; x < columns - 1; x++) {
      const i = (y * columns + x) * 3;
      values[i + 1] = (values[i + 3] - values[i - 3]) / (2 * CELL);
      values[i + 2] =
        (values[i + columns * 3] - values[i - columns * 3]) / (2 * CELL);
    }
  return { columns, rows, cell: CELL, values };
}

function createSurface(letter: Letter) {
  const columns = Math.round((letter.width + PAD * 2) / TEXEL);
  const rows = Math.round((letter.height + PAD * 2) / TEXEL);
  const covered = cover(letter, columns, rows, TEXEL);
  const height = blur(
    depth(letter, covered, columns).map((d) => {
      const t = 1 - Math.min(1, d / BEVEL);
      return Math.sqrt(1 - t * t) * BEVEL;
    }),
    columns,
    1,
  );
  const edge = blur(covered, columns, 1);
  // Sweeps the letter away from the light, then softens the result.
  const cast = new Float32Array(covered);
  for (let step = 1; step <= 25; step += 2) {
    const shift = Math.round(step * 0.78) * columns + Math.round(step * 0.63);
    for (let i = shift; i < cast.length; i++)
      cast[i] = Math.max(cast[i], covered[i - shift] * (1 - step / 50));
  }
  const shadow = blur(cast, columns, 5);
  const near = blur(covered, columns, 5);
  const glow = blur(covered, columns, 18);
  // Two textures: the letter's slope and edge, and what it does to the sand.
  const face = new Uint8Array(covered.length * 4);
  const shade = new Uint8Array(covered.length * 4);
  for (let i = 0; i < covered.length; i++) {
    const dx = ((height[i - 1] ?? 0) - (height[i + 1] ?? 0)) / (2 * TEXEL);
    const dy =
      ((height[i - columns] ?? 0) - (height[i + columns] ?? 0)) / (2 * TEXEL);
    const long = Math.hypot(dx, dy, 1);
    face.set(
      [
        (dx / long) * 127 + 128,
        (dy / long) * 127 + 128,
        edge[i] * 255,
        (height[i] / BEVEL) * 255,
      ],
      i * 4,
    );
    shade.set([shadow[i] * 255, near[i] * 255, glow[i] * 255, 255], i * 4);
  }
  return {
    columns,
    rows,
    width: columns * TEXEL,
    height: rows * TEXEL,
    texel: TEXEL,
    face,
    shade,
  };
}

export interface LetterField {
  flow: ReturnType<typeof createFlow>;
  surface: ReturnType<typeof createSurface>;
}

let fields: LetterField[] | null = null;

// Takes a while, so the page gets a turn between the parts.
export async function prepareLetterFields() {
  if (fields) return;
  const made: LetterField[] = [];
  const turn = () => new Promise((next) => setTimeout(next));
  for (const letter of LETTERS) {
    await turn();
    const flow = createFlow(letter);
    await turn();
    made.push({ flow, surface: createSurface(letter) });
  }
  fields = made;
}

export function getLetterFields() {
  fields ??= LETTERS.map((letter) => ({
    flow: createFlow(letter),
    surface: createSurface(letter),
  }));
  return fields;
}
