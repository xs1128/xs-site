import { describe, expect, it } from 'vitest';
import { growMangrove } from './mangrove';

const COUNT = 3000;
const CORNER = 12;
const tree = growMangrove(COUNT);

describe('the mangrove', () => {
  it('grows the same tree every time', () => {
    const again = growMangrove(COUNT);
    expect(again.leaves.every((v, i) => v === tree.leaves[i])).toBe(true);
    expect(again.wood).toHaveLength(tree.wood.length);
  });

  it('stands on roots in the water, with its crown well above', () => {
    const { wood, leaves } = tree;
    let [lowest, highest, rootSpread] = [Infinity, 0, 0];
    for (let i = 0; i < wood.length; i += CORNER) {
      lowest = Math.min(lowest, wood[i + 2]);
      if (wood[i + 2] < 0.1)
        rootSpread = Math.max(rootSpread, Math.hypot(wood[i], wood[i + 1]));
    }
    for (let i = 2; i < leaves.length; i += CORNER)
      highest = Math.max(highest, leaves[i]);
    expect(lowest).toBeLessThan(0);
    expect(highest).toBeGreaterThan(5);
    expect(rootSpread).toBeGreaterThan(1.2);
    expect(rootSpread).toBeLessThan(2.4);
  });

  it('has no broken numbers and no face without its corners', () => {
    const { wood, leaves, buds, faces } = tree;
    for (const list of [wood, leaves, buds])
      expect(list.every(Number.isFinite)).toBe(true);
    expect(faces.every((corner) => corner < wood.length / CORNER)).toBe(true);
  });

  it('has opened every leaf by the evening', () => {
    expect(tree.buds).toHaveLength(COUNT * 2);
    expect(tree.buds.every((born, i) => i % 2 || born < 0.95)).toBe(true);
  });
});
