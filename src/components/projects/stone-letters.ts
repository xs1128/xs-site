import { LETTERS } from './sand-mark';

// The X and the S of the site icon as distance fields, which the stones' shadow
// melts into.
// A letter's size on the sand, and the empty edge around it, in world units.
// Each must come out whole when scaled to texels.
export const SPREAD = { width: 4.25, depth: 5, edge: 0.5 };
const SCALE = 32;

const FAR = 1e9;

// Squared distance to the nearest zero, along one line (Felzenszwalb).
function sweep(line: Float32Array, length: number) {
  const from = line.slice(0, length);
  const roots = new Int32Array(length);
  const edges = new Float32Array(length + 1);
  let last = 0;
  edges[0] = -FAR;
  edges[1] = FAR;
  for (let q = 1; q < length; q++) {
    let cross;
    do {
      const r = roots[last];
      cross = (from[q] + q * q - from[r] - r * r) / (2 * (q - r));
    } while (cross <= edges[last] && --last >= 0);
    roots[++last] = q;
    edges[last] = cross;
    edges[last + 1] = FAR;
  }
  for (let q = 0, k = 0; q < length; q++) {
    while (edges[k + 1] < q) k++;
    line[q] = (q - roots[k]) ** 2 + from[roots[k]];
  }
}

function distances(
  solid: (i: number) => boolean,
  width: number,
  height: number,
) {
  const field = new Float32Array(width * height);
  for (let i = 0; i < field.length; i++) field[i] = solid(i) ? 0 : FAR;
  const line = new Float32Array(Math.max(width, height));
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) line[y] = field[y * width + x];
    sweep(line, height);
    for (let y = 0; y < height; y++) field[y * width + x] = line[y];
  }
  for (let y = 0; y < height; y++) {
    const row = field.subarray(y * width, (y + 1) * width);
    line.set(row);
    sweep(line, width);
    row.set(line.subarray(0, width));
  }
  return field;
}

// A running average of five, twice, along rows (step 1) or columns.
function soften(
  field: Float32Array,
  step: number,
  length: number,
  lines: number,
) {
  const next = step === 1 ? length : 1;
  const line = new Float32Array(length);
  for (let n = 0; n < lines * 2; n++) {
    const start = (n % lines) * next;
    for (let i = 0; i < length; i++) line[i] = field[start + i * step];
    for (let i = 2; i < length - 2; i++) {
      let sum = 0;
      for (let j = -2; j <= 2; j++) sum += line[i + j];
      field[start + i * step] = sum / 5;
    }
  }
}

export interface StoneLetters {
  width: number;
  height: number;
  // Distances to the X's edge and to the S's, below zero inside.
  data: Float32Array;
}

export function getStoneLetters(): StoneLetters | null {
  const edge = SPREAD.edge * SCALE;
  const width = SPREAD.width * SCALE + 2 * edge;
  const height = SPREAD.depth * SCALE + 2 * edge;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  const data = new Float32Array(width * height * 2);
  LETTERS.forEach((letter, channel) => {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    context.translate(width / 2, height / 2);
    context.scale(
      (width - 2 * edge) / letter.width,
      (height - 2 * edge) / letter.height,
    );
    context.beginPath();
    for (let i = 0; i < letter.outline.length; i += 2)
      context.lineTo(letter.outline[i], letter.outline[i + 1]);
    context.fill();
    const ink = context.getImageData(0, 0, width, height).data;
    const filled = (i: number) => ink[i * 4 + 3] > 127;
    const outside = distances(filled, width, height);
    const inside = distances((i) => !filled(i), width, height);
    const edges = outside.map(
      (out, i) => (Math.sqrt(out) - Math.sqrt(inside[i])) / SCALE,
    );
    // Pixels leave steps along the slanted strokes, which would fray the shadow.
    soften(edges, 1, width, height);
    soften(edges, width, height, width);
    for (let i = 0; i < edges.length; i++) data[i * 2 + channel] = edges[i];
  });
  return { width, height, data };
}
