/* The shape of the sea. No three.js here: the loading skeleton draws the same
   waves before three.js has arrived. */
export const SEA_LEVEL = -2.6;

/* Gerstner swell, [heading x, heading z, wavelength, height]. Each wave slides
   points toward its crest, which is what makes the peaks sharp. */
export const SWELL_PUSH = 1.5;
export const swellSpeed = (k: number) => Math.sqrt(9.8 * k) * 0.78;

export const SWELL: [number, number, number, number][] = [
  [0.986, 0.168, 31, 0.42],
  [-0.419, 0.908, 19, 0.26],
  [0.628, -0.778, 12.3, 0.16],
  [-0.928, -0.373, 7.9, 0.085],
  [0.24, 0.971, 5.3, 0.05],
  [0.83, -0.558, 3.7, 0.03],
];

/** How far the swell moves the resting point (x, z), as [x, height, z]. */
export function swellAt(
  x: number,
  z: number,
  time: number,
): [number, number, number] {
  let shiftX = 0;
  let height = 0;
  let shiftZ = 0;
  for (const [dx, dz, wavelength, amp] of SWELL) {
    const k = (2 * Math.PI) / wavelength;
    const phase = k * (dx * x + dz * z) + time * swellSpeed(k);
    shiftX += dx * amp * SWELL_PUSH * Math.cos(phase);
    shiftZ += dz * amp * SWELL_PUSH * Math.cos(phase);
    height += amp * Math.sin(phase);
  }
  return [shiftX, height, shiftZ];
}
