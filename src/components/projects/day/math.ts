export type Vec3 = readonly [number, number, number];

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const clamp = (value: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, value));

export const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export const approach = (
  from: number,
  to: number,
  amount: number,
  tolerance: number,
) => {
  const next = mix(from, to, amount);
  return Math.abs(to - next) < tolerance ? to : next;
};

export const wrapAngle = (angle: number) =>
  Math.atan2(Math.sin(angle), Math.cos(angle));

export const seededRandom = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

export const add = (a: Vec3, b: Vec3, scale = 1): Vec3 => [
  a[0] + b[0] * scale,
  a[1] + b[1] * scale,
  a[2] + b[2] * scale,
];

export const subtract = (a: Vec3, b: Vec3) => add(a, b, -1);

export const mixVec3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

export const dot = (a: Vec3, b: Vec3) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const length = (v: Vec3) => Math.sqrt(dot(v, v));

export const normalize = (v: Vec3): Vec3 => {
  const size = length(v) || 1;
  return [v[0] / size, v[1] / size, v[2] / size];
};

export interface Frame {
  right: Vec3;
  ahead: Vec3;
  up: Vec3;
}

export function frameOf(heading: number, lean = 0, list = 0): Frame {
  const [sh, ch] = [Math.sin(heading), Math.cos(heading)];
  const [sa, ca] = [Math.sin(lean), Math.cos(lean)];
  const [sb, cb] = [Math.sin(list), Math.cos(list)];
  const upright: Vec3 = [sh * sa, ch * sa, ca];
  return {
    right: [ch * cb + upright[0] * sb, upright[1] * sb - sh * cb, ca * sb],
    ahead: [sh * ca, ch * ca, -sa],
    up: [upright[0] * cb - ch * sb, upright[1] * cb + sh * sb, ca * cb],
  };
}

export const within = (
  { right, ahead, up }: Frame,
  x: number,
  y: number,
  z: number,
): Vec3 => [
  right[0] * x + ahead[0] * y + up[0] * z,
  right[1] * x + ahead[1] * y + up[1] * z,
  right[2] * x + ahead[2] * y + up[2] * z,
];

export const mixFrames = (a: Frame, b: Frame, t: number): Frame => {
  const up = normalize(mixVec3(a.up, b.up, t));
  const right = normalize(cross(mixVec3(a.ahead, b.ahead, t), up));
  return { right, ahead: cross(up, right), up };
};

export function periodicCurve(points: readonly (readonly [number, number])[]) {
  const count = points.length;
  const at = (i: number) => {
    const [t, value] = points[((i % count) + count) % count];
    return [t + Math.floor(i / count), value];
  };
  return (time: number) => {
    const t = time - Math.floor(time);
    const next = points.findIndex(([start]) => start > t);
    const i = next < 0 ? count - 1 : next - 1;
    const [[t0, v0], [t1, v1], [t2, v2], [t3, v3]] = [-1, 0, 1, 2].map((n) =>
      at(i + n),
    );
    const span = t2 - t1;
    const u = (t - t1) / span;
    const slope1 = ((v2 - v0) / (t2 - t0)) * span;
    const slope2 = ((v3 - v1) / (t3 - t1)) * span;
    const [u2, u3] = [u * u, u * u * u];
    return (
      (2 * u3 - 3 * u2 + 1) * v1 +
      (u3 - 2 * u2 + u) * slope1 +
      (3 * u2 - 2 * u3) * v2 +
      (u3 - u2) * slope2
    );
  };
}
