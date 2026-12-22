import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RGFormat,
  RepeatWrapping,
} from 'three';

const NOISE_SIZE = 256;

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/* Two slices of 3D value noise: g is r shifted by (37, 17), so one linear
   fetch blends in x and y and the shader blends in z. */
export function createNoise(): DataTexture {
  const random = seeded(7);
  const base = Uint8Array.from({ length: NOISE_SIZE * NOISE_SIZE }, () =>
    Math.floor(random() * 256),
  );
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 2);

  for (let y = 0; y < NOISE_SIZE; y++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      const at = y * NOISE_SIZE + x;
      const next =
        ((y + 17) % NOISE_SIZE) * NOISE_SIZE + ((x + 37) % NOISE_SIZE);
      data[at * 2] = base[at];
      data[at * 2 + 1] = base[next];
    }
  }

  const texture = new DataTexture(data, NOISE_SIZE, NOISE_SIZE, RGFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/* Tileable ripples: slopes in rg, height in b. Many waves at whole-number
   frequencies, so it repeats without a seam and without a visible grid. */
export function createRipples(size = 256, count = 26): DataTexture {
  const random = seeded(21);
  const height = new Float32Array(size * size);
  const slopeX = new Float32Array(size * size);
  const slopeY = new Float32Array(size * size);
  const step = (2 * Math.PI) / size;

  for (let i = 0; i < count; i++) {
    const frequency = 2 + Math.pow(i / count, 1.4) * 22;
    const heading = random() * Math.PI * 2;
    const fx = Math.round(Math.cos(heading) * frequency);
    const fy = Math.round(Math.sin(heading) * frequency);
    const length = Math.hypot(fx, fy) || 1;
    const amp = 1 / Math.pow(length, 1.15);
    const phase = random() * Math.PI * 2;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const at = y * size + x;
        const angle = (fx * x + fy * y) * step + phase;
        const slope = amp * Math.cos(angle);
        height[at] += amp * Math.sin(angle);
        slopeX[at] += slope * fx;
        slopeY[at] += slope * fy;
      }
    }
  }

  const peak = (values: Float32Array) =>
    values.reduce((max, value) => Math.max(max, Math.abs(value)), 1e-6);
  const slopePeak = Math.max(peak(slopeX), peak(slopeY));
  const heightPeak = peak(height);
  const data = new Uint8Array(size * size * 4);
  for (let at = 0; at < size * size; at++) {
    data[at * 4] = (slopeX[at] / slopePeak) * 127.5 + 127.5;
    data[at * 4 + 1] = (slopeY[at] / slopePeak) * 127.5 + 127.5;
    data[at * 4 + 2] = (height[at] / heightPeak) * 127.5 + 127.5;
    data[at * 4 + 3] = 255;
  }

  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
