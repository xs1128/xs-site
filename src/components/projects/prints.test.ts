import { describe, expect, it } from 'vitest';
import { createPrints, PRINTS } from './prints';

describe('prints in the sand', () => {
  it('sends only the texels under a mark, and keeps older ones there', () => {
    const print = createPrints();
    const foot = print({ kind: 'foot', x: 0, y: -2, heading: 0.4 });
    expect(foot.size).toBeLessThan(16);
    expect(Math.max(...foot.data)).toBe(255);
    expect(foot.data[0]).toBe(0);
    const middle = PRINTS / 2 - foot.size / 2;
    expect(foot.x).toBeCloseTo(middle, -1);
    expect(foot.y).toBeLessThan(middle - 100);
    const roll = print({ kind: 'roll', x: 0, y: -2, heading: 0 });
    expect(Math.max(...roll.data)).toBe(255);
  });

  it('stays on the map at its edge', () => {
    const { x, y, size } = createPrints()({
      kind: 'foot',
      x: 8,
      y: -8,
      heading: 0,
    });
    expect(x + size).toBe(PRINTS);
    expect(y).toBe(0);
  });
});
