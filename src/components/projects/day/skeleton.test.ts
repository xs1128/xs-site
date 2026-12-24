import { describe, expect, it } from 'vitest';
import { FULL_PACE } from './gait';
import { dot, length, normalize, subtract, type Vec3 } from './math';
import { BOAT, PERSON } from './measures';
import { bendLimb, poseSkeleton, type Leg, type Pose } from './skeleton';
import { createWanderer, wander } from './wanderer';

const gap = (a: Vec3, b: Vec3) => length(subtract(a, b));
const pose = (change: Partial<Pose> = {}) =>
  poseSkeleton({
    who: createWanderer(),
    greeting: 0,
    clock: 1,
    eye: [2.6, -11, 3.3],
    ...change,
  });
const kneeBend = ({ hip, knee, ankle }: Leg) =>
  (Math.acos(
    dot(normalize(subtract(knee, hip)), normalize(subtract(ankle, knee))),
  ) *
    180) /
  Math.PI;

describe('the body', () => {
  it('bends a limb without making it longer, and stops at its reach', () => {
    const from = [0, 0, 1] as const;
    for (const to of [
      [0.3, 0.1, 0.4],
      [0, 0, 0.9],
      [2, 0, 0],
    ] as const) {
      const [joint, end] = bendLimb(from, to, 0.4, 0.35, [0, 1, 0]);
      expect(gap(from, joint)).toBeCloseTo(0.4, 2);
      expect(gap(joint, end)).toBeCloseTo(0.35, 2);
    }
  });

  it('bends the knees the way people do when they walk', () => {
    const who = createWanderer();
    who.plan = [{ kind: 'go', x: PERSON.x, y: 90, last: false }];
    Object.assign(who, { x: PERSON.x, y: -8, gait: createWanderer().gait });
    const bends: number[] = [];
    const heights: number[] = [];
    for (let t = 0; t < 6; t += 1 / 60) {
      wander(who, 1 / 60);
      const { legs, pelvis } = pose({ who });
      if (t < 3) continue;
      bends.push(kneeBend(legs[0]));
      heights.push(pelvis.at[2] / PERSON.height);
    }
    expect(who.speed).toBeCloseTo(1);
    expect(Math.min(...bends)).toBeLessThan(16);
    expect(Math.max(...bends)).toBeGreaterThan(48);
    expect(Math.max(...bends)).toBeLessThan(85);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.045);
    expect(FULL_PACE / PERSON.height).toBeLessThan(0.8);
  });

  it('lays both hands on the boat it pushes', () => {
    const who = { ...createWanderer(), lean: 1 };
    const stern = [who.x, who.y + 0.1, BOAT.height] as const;
    for (const { wrist, hand } of pose({ who }).arms) {
      expect(gap(wrist, stern)).toBeLessThan(0.05);
      expect(hand[1]).toBeGreaterThan(0.9);
    }
  });

  it('waves above the head, and puts the other hand to rest', () => {
    const { arms, head } = pose({ greeting: 1 });
    expect(arms[1].wrist[2]).toBeGreaterThan(head.at[2]);
    expect(arms[0].wrist[2]).toBeLessThan(head.at[2] - 0.1);
  });
});
