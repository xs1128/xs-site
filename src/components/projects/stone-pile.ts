// The scene's measures, in world units: across, back, up. The pile stands in the
// middle and the eye looks along "back".
type Vec3 = readonly [number, number, number];

export const HORIZON = 0.42; // from the top of the screen, 0 to 1
export const BEAM = { slant: 0.9, lean: 0.55 };
// How far beside the pile each letter lies.
export const APART = 2.8;
export const PERSON = { x: 0.35, y: -2.35, tall: 0.42 };

// A small stone he can push about.
export const LOOSE = { x: -0.5, y: -2.45, radius: 0.15 };

interface Stone {
  size: Vec3;
  // 0 pale, 1 slate.
  dark: number;
  rest: Vec3;
  spin: number;
  // Where it drifts: at sunrise, before the pile has settled, and at night,
  // when it opens. The last number tips it.
  dawn: readonly [number, number, number, number];
  night: readonly [number, number, number, number];
}

// From the sand up. The red stone lies between the third and the fourth.
export const PILE: Stone[] = [
  {
    size: [1.7, 1.35, 0.62],
    dark: 0.88,
    rest: [0, 0, 0.5],
    spin: 0.2,
    dawn: [0, 0, 0.4, 0.06],
    night: [0, 0.5, -0.1, 0.04],
  },
  {
    size: [1.2, 1.05, 0.46],
    dark: 0.06,
    rest: [0.12, 0, 1.5],
    spin: -0.5,
    dawn: [-0.4, 0.1, 0.85, -0.14],
    night: [-1.5, 0.2, -0.35, -0.35],
  },
  {
    size: [1.42, 1.12, 0.4],
    dark: 0.5,
    rest: [-0.12, 0, 2.29],
    spin: 0.35,
    dawn: [0.42, -0.1, 1.35, 0.16],
    night: [1.35, -0.5, -0.75, 0.42],
  },
  {
    size: [1, 0.86, 0.36],
    dark: 0,
    rest: [-0.05, 0, 4.06],
    spin: -0.25,
    dawn: [-0.45, 0.1, 2.6, -0.22],
    night: [-0.5, 0.2, 1.35, -0.35],
  },
  {
    size: [0.46, 0.42, 0.33],
    dark: 0.8,
    rest: [0.06, 0, 4.69],
    spin: 0.8,
    dawn: [0.4, 0, 3.5, 0.35],
    night: [0.7, -0.2, 2.3, 0.6],
  },
];
export const BALL = {
  rest: [0.06, 0, 3.2] as Vec3,
  dawn: [-0.1, 0, 1.9] as Vec3,
  radius: 0.56,
  // As the sun one flies into.
  lit: 0.9,
};
