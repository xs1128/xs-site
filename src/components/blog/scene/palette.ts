import { Color } from 'three';

type Swatch = Record<
  'zenith' | 'mid' | 'horizon' | 'sunTint' | 'cloudLit' | 'cloudShade',
  Color
> & { cover: number };

const swatch = (
  zenith: string,
  mid: string,
  horizon: string,
  sunTint: string,
  cloudLit: string,
  cloudShade: string,
  cover: number,
): Swatch => ({
  zenith: new Color(zenith),
  mid: new Color(mid),
  horizon: new Color(horizon),
  sunTint: new Color(sunTint),
  cloudLit: new Color(cloudLit),
  cloudShade: new Color(cloudShade),
  cover,
});

/* Keyed by sun height, where 1 is noon and 0 is the horizon. */
const KEYS: [number, Swatch][] = [
  [
    -0.42,
    swatch(
      '#04061f',
      '#0c1c4c',
      '#1b5a78',
      '#5a2f8c',
      '#5f7fc4',
      '#0b1330',
      0.66,
    ),
  ],
  [
    -0.14,
    swatch(
      '#0d0f45',
      '#4b2a86',
      '#e2648c',
      '#ff5a48',
      '#e07ab0',
      '#251a52',
      0.62,
    ),
  ],
  [
    0.06,
    swatch(
      '#1f2f86',
      '#c2588f',
      '#ffb066',
      '#ff8a3c',
      '#ffc08a',
      '#5b3a7e',
      0.58,
    ),
  ],
  [
    0.4,
    swatch(
      '#0f3f9e',
      '#3f86cc',
      '#f0bc94',
      '#ffc98a',
      '#ffe9cc',
      '#5f6cae',
      0.66,
    ),
  ],
  [
    1,
    swatch(
      '#083a9c',
      '#1f7fd0',
      '#9fdcd8',
      '#ffe6b0',
      '#fff6e6',
      '#7da3dc',
      0.7,
    ),
  ],
];

export type SkyPalette = Swatch;

export function paletteAt(height: number): SkyPalette {
  const last = KEYS.length - 1;
  let at = 0;
  while (at < last - 1 && height > KEYS[at + 1][0]) at++;
  const [from, a] = KEYS[at];
  const [to, b] = KEYS[at + 1];
  const raw = Math.min(1, Math.max(0, (height - from) / (to - from)));
  const t = raw * raw * (3 - 2 * raw);
  const blend = (key: Exclude<keyof Swatch, 'cover'>) =>
    a[key].clone().lerp(b[key], t);

  return {
    zenith: blend('zenith'),
    mid: blend('mid'),
    horizon: blend('horizon'),
    sunTint: blend('sunTint'),
    cloudLit: blend('cloudLit'),
    cloudShade: blend('cloudShade'),
    cover: a.cover + (b.cover - a.cover) * t,
  };
}
