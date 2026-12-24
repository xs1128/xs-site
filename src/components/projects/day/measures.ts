import type { Vec3 } from './math';

export const HORIZON = 0.42;
export const LETTER = { offsetX: 3.5, y: -2.5, width: 2.9, depth: 3.7 };
export const PERSON = { x: 0.7, y: -2.75, height: 0.44, wading: 0.062 };
export const BOAT = { x: -1, y: -3.3, halfLength: 0.27, height: 0.2 };
export const ROOT_RADIUS = 1.95;
export const SAPLING_SCALE = 0.42;
export const LEAF_SUN: { center: Vec3; radius: number } = {
  center: [0, -0.6, 3.6],
  radius: 0.95,
};
