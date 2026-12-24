import type { Vec3 } from './math';

const { PI, cos, hypot, sin } = Math;
const FLOATS = 6;

export interface PatchPlan {
  material: number;
  rows: number;
  columns: number;
  closed: boolean;
  shade?: (along: number, around: number) => number;
}

export interface Section {
  center: Vec3;
  right: Vec3;
  ahead: Vec3;
  width: number;
  front: number;
  back?: number;
}

export interface Patch {
  readonly rows: number;
  readonly columns: number;
  place(row: number, column: number, x: number, y: number, z: number): void;
  ring(row: number, section: Section, bulge?: (angle: number) => number): void;
  smooth(): void;
}

export interface PatchWork {
  surface: Float32Array;
  threads: Float32Array;
  faces: Uint32Array;
  patches: Patch[];
}

export const angleOf = (column: number, columns: number) =>
  (column / columns) * 2 * PI;

export function cutPatches(plans: readonly PatchPlan[]): PatchWork {
  const across = ({ columns, closed }: PatchPlan) => columns + (closed ? 1 : 0);
  const corners = plans.reduce((n, plan) => n + plan.rows * across(plan), 0);
  const surface = new Float32Array(corners * FLOATS);
  const threads = new Float32Array(corners * 4);
  const faces: number[] = [];
  let first = 0;

  const patches = plans.map((plan): Patch => {
    const { material, rows, columns, closed, shade } = plan;
    const wide = across(plan);
    const start = first;
    first += rows * wide;
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < wide; column++) {
        const [along, around] = [row / (rows - 1), column / (wide - 1)];
        const corner = start + row * wide + column;
        threads.set(
          [material, along, around, shade?.(along, around) ?? 1],
          corner * 4,
        );
        if (row < rows - 1 && column < wide - 1)
          faces.push(
            ...[corner, corner + 1, corner + wide],
            ...[corner + 1, corner + wide + 1, corner + wide],
          );
      }
    const offset = (row: number, column: number) =>
      (start + row * wide + column) * FLOATS;

    const place: Patch['place'] = (row, column, x, y, z) => {
      const at = offset(row, column);
      surface[at] = x;
      surface[at + 1] = y;
      surface[at + 2] = z;
      if (closed && column === 0) place(row, columns, x, y, z);
    };

    return {
      rows,
      columns,
      place,
      ring(row, { center, right, ahead, width, front, back = front }, bulge) {
        for (let column = 0; column < columns; column++) {
          const angle = angleOf(column, columns);
          const swell = bulge ? bulge(angle) : 0;
          const s = sin(angle);
          const x = cos(angle) * (width + swell);
          const y = s * ((s > 0 ? front : back) + swell);
          place(
            row,
            column,
            center[0] + right[0] * x + ahead[0] * y,
            center[1] + right[1] * x + ahead[1] * y,
            center[2] + right[2] * x + ahead[2] * y,
          );
        }
      },
      smooth() {
        for (let row = 0; row < rows; row++)
          for (let column = 0; column < wide; column++) {
            const isSeam = closed && column % columns === 0;
            const before = offset(
              row,
              isSeam ? columns - 1 : Math.max(0, column - 1),
            );
            const after = offset(
              row,
              isSeam ? 1 : Math.min(wide - 1, column + 1),
            );
            const above = offset(Math.max(0, row - 1), column);
            const below = offset(Math.min(rows - 1, row + 1), column);
            const ax = surface[after] - surface[before];
            const ay = surface[after + 1] - surface[before + 1];
            const az = surface[after + 2] - surface[before + 2];
            const bx = surface[above] - surface[below];
            const by = surface[above + 1] - surface[below + 1];
            const bz = surface[above + 2] - surface[below + 2];
            const nx = ay * bz - az * by;
            const ny = az * bx - ax * bz;
            const nz = ax * by - ay * bx;
            const size = hypot(nx, ny, nz) || 1;
            const at = offset(row, column);
            surface[at + 3] = nx / size;
            surface[at + 4] = ny / size;
            surface[at + 5] = nz / size;
          }
      },
    };
  });
  return { surface, threads, faces: new Uint32Array(faces), patches };
}

export const SURFACE_LAYOUT = [
  ['position', 3],
  ['normal', 3],
] as const;
export const THREAD_LAYOUT = [['thread', 4]] as const;
