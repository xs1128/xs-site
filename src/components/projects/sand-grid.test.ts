import { describe, expect, it } from 'vitest';
import {
  createSandGrid,
  LOOSE,
  part,
  plough,
  settle,
  slide,
  STILL,
  type SandGrid,
} from './sand-grid';
import { ACROSS, getLetterFields } from './sand-mark';

const near = ({ columns, cell }: SandGrid, x: number, y: number) =>
  Math.round(y / cell[1]) * columns + Math.round(x / cell[0]);
const heightAt = (grid: SandGrid, x: number, y: number) =>
  grid.loose[near(grid, x, y) * LOOSE];
const volume = ({ loose }: SandGrid) =>
  loose.reduce((sum, value, i) => (i % LOOSE ? sum : sum + value), 0);
const steepest = ({ columns, loose, cell }: SandGrid) => {
  let most = 0;
  for (let i = 0; i + LOOSE < loose.length; i += LOOSE)
    if ((i / LOOSE + 1) % columns)
      most = Math.max(most, Math.abs(loose[i] - loose[i + LOOSE]) / cell[0]);
  return most;
};

describe('sand grid', () => {
  it('covers the area and stays within 16-bit indices on huge screens', () => {
    for (const [width, height] of [
      [320, 600],
      [5120, 760],
    ]) {
      const { columns, rows, still } = createSandGrid(width, height);
      expect(columns * rows).toBeLessThan(65536);
      expect(still.at(-STILL)).toBeCloseTo(width, 1);
      expect(still.at(1 - STILL)).toBeCloseTo(height, 1);
    }
  });

  it('digs a groove, banks it up, and leaves the rest alone', () => {
    const grid = createSandGrid(800, 600);
    plough(grid, 250, 300, 500, 300, 24, 9);
    expect(heightAt(grid, 400, 300)).toBeLessThan(-7);
    expect(heightAt(grid, 400, 334)).toBeGreaterThan(1);
    expect(heightAt(grid, 400, 266)).toBeGreaterThan(1);
    expect(heightAt(grid, 400, 100)).toBe(0);
    expect(grid.loose[near(grid, 400, 100) * LOOSE + 1]).toBe(0);
  });

  it('moves sand without making or losing any', () => {
    const grid = createSandGrid(800, 600);
    for (let i = 0; i < 20; i++) {
      plough(grid, 250, 200 + i * 8, 500, 240 + i * 8, 24, 9);
      slide(grid);
    }
    expect(Math.abs(volume(grid))).toBeLessThan(1);
  });

  it('lets steep piles slide', () => {
    const grid = createSandGrid(800, 600);
    grid.loose[near(grid, 400, 300) * LOOSE] = 40;
    for (let i = 0; i < 300; i++) slide(grid);
    expect(steepest(grid)).toBeLessThan(0.7);
    expect(volume(grid)).toBeCloseTo(40, 1);
  });

  it('settles completely flat', () => {
    const grid = createSandGrid(800, 600);
    plough(grid, 780, 5, 900, -20, 24, 9);
    let loose = settle(grid, 1);
    expect(loose).toBe(true);
    expect(grid.loose.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < 200 && loose; i++) loose = settle(grid, 0.9);
    expect(loose).toBe(false);
    for (let i = 0; i < grid.loose.length; i += LOOSE)
      expect(Math.max(...grid.loose.slice(i, i + 4).map(Math.abs))).toBe(0);
  });

  it('parts the lines around a letter and leaves no seam', () => {
    const grid = createSandGrid(1600, 1200);
    const [{ flow }] = getLetterFields();
    part(grid, [{ flow, x: 800, y: 600 }], 1);
    // On the X's crossing, the step aside cancels the line's own position.
    const [x, y, aside] = grid.still.slice(near(grid, 800, 600) * STILL);
    const own = (x - 800) * ACROSS[0] + (y - 600) * ACROSS[1];
    expect(aside + own).toBeCloseTo(0, 0);
    // At the edge of the solved area it has faded to nothing.
    for (let column = 0; column < flow.columns; column++)
      expect(Math.abs(flow.values[(flow.columns + column) * 3])).toBeLessThan(
        0.05,
      );
    expect(flow.values.every(Number.isFinite)).toBe(true);
  });
});
