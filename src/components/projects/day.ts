import type { Day, Tint } from './DayRenderer';
import { APART, BALL, BEAM, HORIZON, LOOSE, PERSON, PILE } from './stone-pile';
import type { Wanderer } from './wanderer';

// One day, from 0 (sunrise) to 1 (night). The beam rests twice, where the
// shadow is a letter.
export const MORNING = 0.26;
export const EVENING = 0.7;
export const REST = 0.06;
// How much of the way is the day. The rest leads into the stone.
// By then the last stone has come down.
const LANDED = 0.17;
export const DAY = 0.66;
// How long the shadow takes to melt into a letter.
const MELT = 0.09;

type Colour = readonly [number, number, number];
const hex = (value: string): Colour => {
  const n = parseInt(value.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (a: number, b: number, t: number) => {
  const s = clamp((t - a) / (b - a));
  return s * s * (3 - 2 * s);
};
const blend = (a: Colour, b: Colour, t: number) =>
  a.map((v, i) => mix(v, b[i], t)) as unknown as Colour;

export type Palette = Record<'cream' | 'card' | 'accent' | 'charcoal', string>;

export interface Moment {
  time: number;
  // From 0 (night) to 1 (inside the sun).
  dive: number;
  // How far the shadow has taken its colour.
  ember: number;
  // How far the eye has gone over to the person, how far it then stands back,
  // and where it looks from there.
  eyes: number;
  half: number;
  turn: number;
  tilt: number;
  who: Pick<Wanderer, 'x' | 'y' | 'z' | 'heading' | 'walked' | 'loose'>;
  climb: number;
  // The red stone lights up under his hands.
  touch: number;
}
export interface Camera {
  eye: readonly number[];
  view: number;
  gaze: readonly number[];
}

const { cos, sin } = Math;
const gazeOf = (turn: number, tilt: number) => [
  ...[cos(turn), -sin(turn), 0],
  ...[sin(turn) * cos(tilt), cos(turn) * cos(tilt), sin(tilt)],
  ...[-sin(turn) * sin(tilt), -cos(turn) * sin(tilt), cos(tilt)],
];
// From the world into a stone that is spun on the spot, then tipped.
const intoStone = (spin: number, tip: number) => [
  ...[cos(spin) * cos(tip), -sin(spin), -cos(spin) * sin(tip)],
  ...[sin(spin) * cos(tip), cos(spin), -sin(spin) * sin(tip)],
  ...[sin(tip), 0, cos(tip)],
];
// Wide screens take in both shadows, tall ones a single letter.
const viewOf = (width: number, height: number) =>
  width < height
    ? (0.62 * height) / width
    : Math.max(0.94, (1.5 * height) / width);

// Where a direction from the eye lands on the screen; null behind it.
export function project(
  { gaze, view }: Camera,
  way: readonly number[],
  width: number,
  height: number,
): [number, number, number] | null {
  const [right, ahead, up] = [0, 3, 6].map(
    (n) => way[0] * gaze[n] + way[1] * gaze[n + 1] + way[2] * gaze[n + 2],
  );
  if (ahead < 0.05) return null;
  const scale = height / view / ahead;
  return [width / 2 + right * scale, height * HORIZON - up * scale, scale];
}

export function createDay(
  palette: Palette,
): (moment: Moment, width: number, height: number) => Day {
  const c = Object.fromEntries(
    Object.entries(palette).map(([name, value]) => [name, hex(value)]),
  ) as Record<keyof Palette, Colour>;
  // Every orange here is the one accent, let down with cream.
  const soft = blend(c.accent, c.cream, 0.3);
  const brand = [...c.cream, ...soft, ...c.accent];
  const night = blend(c.charcoal, [0, 0, 0], 0.12);
  const looks: [number, Record<Tint, Colour>][] = [
    [
      0,
      {
        skyHigh: blend(c.card, soft, 0.12),
        skyLow: blend(soft, c.cream, 0.35),
        sand: blend(c.card, soft, 0.22),
        shade: blend(c.charcoal, soft, 0.35),
        stone: blend(blend(c.card, soft, 0.3), c.charcoal, 0.08),
        ember: c.accent,
      },
    ],
    [
      MORNING,
      {
        skyHigh: c.cream,
        skyLow: blend(c.card, soft, 0.16),
        sand: blend(c.cream, c.card, 0.5),
        shade: blend(c.charcoal, soft, 0.25),
        stone: blend(blend(c.card, soft, 0.2), c.charcoal, 0.08),
        ember: c.accent,
      },
    ],
    [
      EVENING,
      {
        skyHigh: blend(c.accent, c.cream, 0.1),
        skyLow: blend(c.cream, c.accent, 0.42),
        sand: blend(c.card, soft, 0.3),
        shade: blend(c.charcoal, c.accent, 0.18),
        stone: blend(blend(c.card, soft, 0.34), c.charcoal, 0.1),
        ember: c.charcoal,
      },
    ],
    [
      0.88,
      {
        skyHigh: blend(c.charcoal, c.accent, 0.2),
        skyLow: blend(c.accent, soft, 0.3),
        sand: blend(c.charcoal, c.accent, 0.34),
        shade: night,
        stone: blend(blend(c.card, soft, 0.4), c.charcoal, 0.4),
        ember: night,
      },
    ],
    [
      1,
      {
        skyHigh: night,
        skyLow: c.charcoal,
        sand: c.charcoal,
        shade: night,
        stone: blend(blend(c.card, soft, 0.2), c.charcoal, 0.4),
        ember: night,
      },
    ],
  ];

  return (moment, width, height) => {
    const { time, dive, ember, eyes, half, tilt, who, climb } = moment;
    const next = Math.max(
      1,
      looks.findIndex(([at]) => at >= time),
    );
    const [from, before] = looks[next - 1];
    const [to, after] = looks[next];
    const t = smooth(from, to, time);
    const colours = Object.fromEntries(
      Object.keys(before).map((name) => [
        name,
        blend(before[name as Tint], after[name as Tint], t),
      ]),
    ) as Record<Tint, Colour>;
    const wide = width > height;
    const side =
      -0.9 * (1 - smooth(0, MORNING - REST, time)) -
      1 +
      smooth(MORNING + REST, 0.48, time) +
      smooth(0.48, EVENING - REST, time) +
      1.3 * smooth(EVENING + REST, 0.95, time);
    const noon =
      smooth(MORNING + REST, 0.48, time) *
      (1 - smooth(0.48, EVENING - REST, time));
    const spell = (rest: number) =>
      smooth(rest - REST - MELT, rest - REST, time) *
      (1 - smooth(rest + REST, rest + REST + MELT, time));

    const dawn = 1 - smooth(0.02, LANDED, time);
    const apart = smooth(0, 0.6, dive);
    const shift = (rest: number, a: number, b: number) =>
      rest + a * dawn * (wide ? 1 : 0.35) + b * apart;
    const ball = BALL.rest.map((v, i) => shift(v, BALL.dawn[i], 0));

    // Tall screens show one letter at a time, so the eye walks to it. It starts
    // and ends with the stones in the middle.
    const pan =
      Math.max(-1, Math.min(1, side)) *
      smooth(0, MORNING - REST, time) *
      (1 - smooth(EVENING + REST, 0.96, time));
    // From close under the pile, back to where its shadow shows, and at last
    // into the sun among the stones.
    const back = smooth(0, MORNING - REST, time);
    const close = wide ? [-2.3, -7.4, 1.7] : [0, -11, 3];
    const away = [
      -pan * (wide ? 2 : APART),
      wide ? -9.3 : -11.2,
      wide ? 3.4 : 5,
    ];
    const enter = smooth(0.2, 1, dive) ** 1.6;
    const inside = [ball[0], ball[1] - 0.3, ball[2]];
    // Or over to the person, who goes home when the eye leaves.
    const [x0, y0, z0] = [
      mix(PERSON.x, who.x, eyes),
      mix(PERSON.y, who.y, eyes),
      who.z * eyes,
    ];
    // His own eyes look out from the stones he hangs on; from behind one sees
    // him climb.
    const turn = who.heading + moment.turn + Math.PI * climb * (1 - half);
    const behind = [
      x0 - Math.sin(turn) * 3.1 * half,
      y0 - Math.cos(turn) * 3.1 * half,
    ];
    const free = Math.hypot(...behind);
    if (half > 0 && z0 < 4.6 && free < 2.4 * half) {
      behind[0] *= (2.4 * half) / Math.max(free, 0.01);
      behind[1] *= (2.4 * half) / Math.max(free, 0.01);
    }
    const theirs = [...behind, z0 + mix(PERSON.tall * 0.92, 1.05, half)];
    const eye = [0, 1, 2].map((i) =>
      mix(mix(mix(close[i], away[i], back), inside[i], enter), theirs[i], eyes),
    );
    const normal = viewOf(width, height);
    const camera: Camera = {
      eye,
      view: mix(normal, Math.max(1.35, normal), eyes),
      // The higher he is, the more there is to see below.
      gaze: gazeOf(turn * eyes, (tilt - z0 * mix(0.05, 0.085, half)) * eyes),
    };
    const figure = {
      who: [
        x0,
        y0,
        z0,
        Math.sin((who.walked / 0.34) * Math.PI * 2) *
          Math.min(1, who.walked * 4),
      ] as const,
      climb: climb * eyes,
      touch: moment.touch,
      loose: [
        mix(LOOSE.x, who.loose.x, eyes),
        mix(LOOSE.y, who.loose.y, eyes),
        LOOSE.radius * 0.8,
        LOOSE.radius,
      ] as const,
    };

    // The sun hangs in the world, not on the screen.
    const [x, y, radius] = sunAt(time, width, height);
    const seen = project(
      camera,
      [((x - width / 2) / height) * normal, 1, (HORIZON - y / height) * normal],
      width,
      height,
    );
    return {
      ...camera,
      ...figure,
      beam: [side * BEAM.slant, BEAM.lean * mix(1, 0.2, noon)],
      sun: seen
        ? [seen[0], seen[1], (radius * normal) / camera.view]
        : [-1e5, -1e5, 1],
      word: [spell(MORNING), spell(EVENING)],
      places: PILE.flatMap(({ rest, dawn, night }) =>
        rest.map((v, i) => shift(v, dawn[i], night[i])),
      ),
      turns: PILE.flatMap(({ spin, dawn, night }) =>
        intoStone(spin, shift(0, dawn[3], night[3])),
      ),
      ball: [ball[0], ball[1], ball[2], mix(BALL.radius, BALL.lit, apart)],
      light:
        mix(0.6, 1, smooth(0, 0.16, time)) * (1 - smooth(0.84, 0.97, time)),
      stars: smooth(0.86, 1, time),
      ember,
      haze: 1 - smooth(0.8, 0.94, time),
      colours,
      brand,
      settled: dawn === 0 && apart === 0,
    };
  };
}

const EAST = 0.1;
const WEST = 0.9;

// Whether the stones lie on each other, this far along the way.
export const isSettled = (way: number) => way >= LANDED * DAY && way <= DAY;

export function sunAt(
  time: number,
  width: number,
  height: number,
): [number, number, number] {
  const radius = Math.min(width * 0.14, height * 0.13);
  const up = Math.sin(((time + 0.06) / 0.96) * Math.PI);
  // At its highest it clears the bar at the top.
  const highest = Math.max(height * 0.1, 72) + radius * 1.1;
  return [
    width * mix(EAST, WEST, time),
    // Below the edge of the sand it sinks well out of sight.
    up > 0
      ? mix(height * HORIZON, highest, up)
      : height * HORIZON - up * radius * 4.2,
    radius,
  ];
}

export const timeAt = (x: number, width: number) =>
  clamp((x / width - EAST) / (WEST - EAST));
