import { describe, expect, it } from 'vitest';
import { LETTER } from './measures';
import { createRaft, spellLetters, type Raft, type Stir } from './raft';

const COUNT = 600;
const X = [1, 0] as const;
const S = [0, 1] as const;
const NOTHING = [0, 0] as const;
const letters = spellLetters(COUNT);

const float = (
  raft: Raft,
  seconds: number,
  letterPull: readonly [number, number],
  stirs: Stir[] = [],
) => {
  let isMoving = true;
  for (let t = 0; t < seconds; t += 0.05)
    isMoving = raft.step(0.05, { letterPull, growth: 1, clock: 0, stirs });
  return isMoving;
};

const shareWithin = ({ leaves }: Raft, side: number) => {
  let count = 0;
  for (let i = 0; i < leaves.length; i += 4)
    if (
      Math.abs(leaves[i] - side * LETTER.offsetX) < LETTER.width / 2 + 0.1 &&
      Math.abs(leaves[i + 1] - LETTER.y) < LETTER.depth / 2 + 0.1
    )
      count++;
  return count / COUNT;
};

describe('the leaves on the water', () => {
  it('float into the X, then into the S, then apart', () => {
    const raft = createRaft(letters);
    float(raft, 1, NOTHING);
    expect(shareWithin(raft, 1)).toBeLessThan(0.3);
    float(raft, 15, X);
    expect(shareWithin(raft, 1)).toBeGreaterThan(0.9);
    float(raft, 15, S);
    expect(shareWithin(raft, -1)).toBeGreaterThan(0.9);
    float(raft, 15, NOTHING);
    expect(shareWithin(raft, -1)).toBeLessThan(0.3);
  });

  it('flee from a hand, drift back, and come to rest', () => {
    const raft = createRaft(letters);
    float(raft, 15, X);
    float(raft, 0.5, X, [{ x: LETTER.offsetX, y: LETTER.y, vx: 3, vy: 0 }]);
    raft.splash(LETTER.offsetX, LETTER.y - 1);
    float(raft, 0.3, X);
    expect(shareWithin(raft, 1)).toBeLessThan(0.88);
    expect(float(raft, 20, X)).toBe(false);
    expect(shareWithin(raft, 1)).toBeGreaterThan(0.9);
    expect(raft.leaves.some(Number.isNaN)).toBe(false);
  });
});
