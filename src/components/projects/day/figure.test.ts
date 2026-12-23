import { describe, expect, it } from 'vitest';
import {
  BODY_PARTS,
  bendLimb,
  footfall,
  poseFigure,
  type BodyPart,
  type Pose,
} from './figure';
import { length, subtract, type Vec3 } from './math';
import { BOAT, PERSON } from './measures';
import { STRIDE, createWanderer } from './wanderer';

const pose = (change: Partial<Pose> = {}) =>
  poseFigure({
    who: createWanderer(),
    greeting: 0,
    clock: 1,
    eye: [2.6, -11, 3.3],
    ...change,
  });
const endOf = (bones: Float32Array, part: BodyPart) => {
  const at = BODY_PARTS.indexOf(part) * 6 + 3;
  return [bones[at], bones[at + 1], bones[at + 2]] as const;
};
const gap = (a: Vec3, b: Vec3) => length(subtract(a, b));

describe('the person', () => {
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

  it('keeps one foot on the ground at every moment of a walk', () => {
    for (let beat = 0; beat < 4; beat += 0.05) {
      const heights = [-1, 1].map((side) => footfall(beat, side).up);
      expect(Math.min(...heights)).toBe(0);
    }
  });

  it('leaves a foot where it stepped while the body walks on', () => {
    const boots = [-0.35, -0.1, 0.1].map((beat) => {
      const who = {
        ...createWanderer(),
        speed: 1,
        walked: (5 + beat) * STRIDE,
        y: -3 + beat * STRIDE,
      };
      return endOf(pose({ who }).bones, 'rightBoot');
    });
    expect(gap(boots[0], boots[1])).toBeLessThan(0.06 * PERSON.height);
    expect(gap(boots[1], boots[2])).toBeLessThan(0.06 * PERSON.height);
  });

  it('lays both hands on the boat it pushes', () => {
    const who = { ...createWanderer(), lean: 1 };
    const { bones } = pose({ who });
    const stern = [who.x, who.y + 0.1, BOAT.height] as const;
    for (const hand of ['leftHand', 'rightHand'] as const)
      expect(gap(endOf(bones, hand), stern)).toBeLessThan(0.07);
  });

  it('lies whole inside its bounds, whatever they do', () => {
    const who = { ...createWanderer(), lean: 1, turning: 1 };
    for (const greeting of [0, 0.4, 1]) {
      const { bones, bounds } = pose({ who, greeting });
      const [x, y, z, radius] = bounds;
      expect(bones).toHaveLength(BODY_PARTS.length * 6);
      expect(radius).toBeLessThan(PERSON.height);
      for (let i = 0; i < bones.length; i += 3) {
        const corner = [bones[i], bones[i + 1], bones[i + 2]] as const;
        expect(gap(corner, [x, y, z])).toBeLessThan(radius);
      }
    }
  });
});
