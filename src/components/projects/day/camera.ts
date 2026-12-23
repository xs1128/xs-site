import { poseFigure, type Figure } from './figure';
import { clamp, mix, mixVec3, normalize, smoothstep, type Vec3 } from './math';
import { HORIZON, LEAF_SUN, LETTER, PERSON } from './measures';
import { STRIDE, type Wanderer } from './wanderer';

export const MORNING = 0.26;
export const EVENING = 0.7;
export const LETTER_REST = 0.06;
export const DAY_SHARE = 0.66;
const LETTER_FORMING = 0.09;
const STEP_BACK = 1.6;
const CLEAR_OF_ROOTS = 2.3;
const FURTHEST_TOUCH = 26;
const SUN_EAST = 0.1;
const SUN_WEST = 0.9;

export type Brand = Record<'cream' | 'card' | 'accent' | 'charcoal', string>;

const TINTS = ['skyHigh', 'skyLow', 'depths', 'bark', 'leaf', 'pale'] as const;
type Tints = Record<(typeof TINTS)[number], Vec3>;
export type Colours = Tints &
  Record<'cream' | 'coral' | 'accent' | 'charcoal', Vec3>;

export interface Moment {
  time: number;
  dive: number;
  inPerson: number;
  stepBack: number;
  turn: number;
  tilt: number;
  who: Wanderer;
  greeting: number;
  clock: number;
}

export interface Camera {
  eye: Vec3;
  axes: readonly number[];
  viewHeight: number;
}

export interface Scene extends Camera {
  sunDisc: Vec3;
  lightDir: Vec3;
  daylight: number;
  starlight: number;
  glow: number;
  haze: number;
  growth: number;
  flight: number;
  colours: Colours;
  figure: Figure;
  boat: Vec3;
}

interface Screen {
  width: number;
  height: number;
}

const parseHex = (hex: string): Vec3 => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const cameraAxes = (turn: number, tilt: number) => {
  const [st, ct] = [Math.sin(turn), Math.cos(turn)];
  const [sp, cp] = [Math.sin(tilt), Math.cos(tilt)];
  const right = [ct, -st, 0];
  const ahead = [st * cp, ct * cp, sp];
  const up = [-st * sp, -ct * sp, cp];
  return [...right, ...ahead, ...up];
};

export function project(
  { eye, axes, viewHeight }: Camera,
  [x, y, z]: Vec3,
  { width, height }: Screen,
) {
  const along = (axis: number) =>
    (x - eye[0]) * axes[axis] +
    (y - eye[1]) * axes[axis + 1] +
    (z - eye[2]) * axes[axis + 2];
  const ahead = along(3);
  if (ahead < 0.05) return null;
  const scale = height / viewHeight / ahead;
  return {
    x: width / 2 + along(0) * scale,
    y: height * HORIZON - along(6) * scale,
    scale,
  };
}

export function screenToWater(
  { eye, axes, viewHeight }: Camera,
  { x, y }: { x: number; y: number },
  { width, height }: Screen,
) {
  const right = ((x - width / 2) / height) * viewHeight;
  const up = (HORIZON - y / height) * viewHeight;
  const ray = [0, 1, 2].map(
    (n) => right * axes[n] + axes[3 + n] + up * axes[6 + n],
  );
  if (ray[2] >= -0.02) return null;
  const distance = -eye[2] / ray[2];
  return distance > FURTHEST_TOUCH
    ? null
    : { x: eye[0] + ray[0] * distance, y: eye[1] + ray[1] * distance };
}

export function isBehindRoots({ eye, figure }: Scene) {
  const [x, y] = figure.bounds;
  const [dx, dy] = [x - eye[0], y - eye[1]];
  const nearest = -(eye[0] * dx + eye[1] * dy) / (dx * dx + dy * dy);
  const gap = Math.hypot(eye[0] + dx * nearest, eye[1] + dy * nearest);
  return nearest < 1 && gap < 1.3;
}

export function sunOnScreen(time: number, { width, height }: Screen) {
  const radius = Math.min(width * 0.14, height * 0.13);
  const rise = Math.sin(((time + 0.06) / 0.96) * Math.PI);
  const highest = Math.max(height * 0.1, 72) + radius * 1.1;
  const horizon = height * HORIZON;
  return {
    x: width * mix(SUN_EAST, SUN_WEST, time),
    y: rise > 0 ? mix(horizon, highest, rise) : horizon - rise * radius * 4.2,
    radius,
  };
}

export const timeAtSunX = (x: number, width: number) =>
  clamp((x / width - SUN_EAST) / (SUN_WEST - SUN_EAST));

const restingAt = (rest: number, time: number, hold: number, fade: number) =>
  smoothstep(rest - hold - fade, rest - hold, time) *
  (1 - smoothstep(rest + hold, rest + hold + fade, time));

export const letterPullAt = (time: number): [number, number] => [
  restingAt(MORNING, time, LETTER_REST, LETTER_FORMING),
  restingAt(EVENING, time, LETTER_REST, LETTER_FORMING),
];

const viewHeightFor = ({ width, height }: Screen) =>
  width < height
    ? (0.62 * height) / width
    : Math.max(0.94, (1.5 * height) / width);

const growthAt = (time: number) =>
  0.14 +
  0.44 * smoothstep(0, MORNING, time) +
  0.42 * smoothstep(MORNING, 0.62, time);

function eyeOnTree({ time, dive }: Moment, { width, height }: Screen): Vec3 {
  const wide = width > height;
  const morning = restingAt(MORNING, time, 0.036, 0.154);
  const evening = restingAt(EVENING, time, 0.036, 0.154);
  const lift = Math.max(morning, evening);
  const young = 1 - smoothstep(0, MORNING, time);
  const distance = wide ? 12.7 : 15.5;
  const aside = wide ? 2.6 : LETTER.offsetX * 0.86;
  const eye: Vec3 = [
    (morning - evening) * aside - (wide ? 1.7 * young : 0),
    -mix(mix(distance, distance * 0.62, young), wide ? 11 : 12.4, lift),
    mix(mix(1.35, 0.8, young), wide ? 3.3 : 4.6, lift),
  ];
  const [x, y, z] = LEAF_SUN.center;
  return mixVec3(eye, [x, y - 0.3, z], smoothstep(0.34, 1, dive) ** 1.7);
}

function eyeOfPerson({ who, turn, stepBack }: Moment): Vec3 {
  const heading = who.heading + turn;
  const x = who.x - Math.sin(heading) * STEP_BACK * stepBack;
  const y = who.y - Math.cos(heading) * STEP_BACK * stepBack;
  const clear = CLEAR_OF_ROOTS * stepBack;
  const away = Math.max(Math.hypot(x, y), 0.01);
  const push = Math.max(1, clear / away);
  const stride = (who.walked / STRIDE) * 2 * Math.PI;
  const bob = (0.5 - 0.5 * Math.cos(stride)) * Math.abs(who.speed) * 0.012;
  return [x * push, y * push, mix(PERSON.height * 0.92 - bob, 0.64, stepBack)];
}

function createPalette(brand: Brand): (time: number) => Colours {
  const cream = parseHex(brand.cream);
  const card = parseHex(brand.card);
  const accent = parseHex(brand.accent);
  const charcoal = parseHex(brand.charcoal);
  const coral = mixVec3(accent, cream, 0.3);
  const night = mixVec3(charcoal, [0, 0, 0], 0.12);
  const wood = mixVec3(charcoal, card, 0.42);
  const keyframes: { time: number; tints: Tints }[] = [
    {
      time: 0,
      tints: {
        skyHigh: mixVec3(card, coral, 0.12),
        skyLow: mixVec3(coral, cream, 0.35),
        depths: mixVec3(charcoal, coral, 0.42),
        bark: mixVec3(wood, coral, 0.2),
        leaf: accent,
        pale: mixVec3(card, coral, 0.3),
      },
    },
    {
      time: MORNING,
      tints: {
        skyHigh: cream,
        skyLow: mixVec3(card, coral, 0.16),
        depths: mixVec3(charcoal, mixVec3(card, coral, 0.35), 0.5),
        bark: mixVec3(wood, coral, 0.12),
        leaf: accent,
        pale: mixVec3(card, coral, 0.2),
      },
    },
    {
      time: EVENING,
      tints: {
        skyHigh: mixVec3(accent, cream, 0.28),
        skyLow: mixVec3(cream, accent, 0.2),
        depths: mixVec3(charcoal, accent, 0.2),
        bark: mixVec3(wood, charcoal, 0.35),
        leaf: mixVec3(accent, charcoal, 0.06),
        pale: mixVec3(card, coral, 0.34),
      },
    },
    {
      time: 0.88,
      tints: {
        skyHigh: mixVec3(charcoal, accent, 0.2),
        skyLow: mixVec3(accent, coral, 0.3),
        depths: mixVec3(night, accent, 0.12),
        bark: mixVec3(wood, charcoal, 0.4),
        leaf: accent,
        pale: mixVec3(mixVec3(card, coral, 0.4), charcoal, 0.4),
      },
    },
    {
      time: 1,
      tints: {
        skyHigh: night,
        skyLow: mixVec3(charcoal, accent, 0.08),
        depths: night,
        bark: mixVec3(wood, charcoal, 0.6),
        leaf: accent,
        pale: mixVec3(mixVec3(card, coral, 0.2), charcoal, 0.4),
      },
    },
  ];
  return (time) => {
    const next = Math.max(
      1,
      keyframes.findIndex((keyframe) => keyframe.time >= time),
    );
    const [from, to] = [keyframes[next - 1], keyframes[next]];
    const t = smoothstep(from.time, to.time, time);
    const tints = Object.fromEntries(
      TINTS.map((name) => [name, mixVec3(from.tints[name], to.tints[name], t)]),
    ) as Tints;
    return { ...tints, cream, coral, accent, charcoal };
  };
}

export function createScenery(brand: Brand) {
  const coloursAt = createPalette(brand);
  return (moment: Moment, screen: Screen): Scene => {
    const { time, dive, inPerson, who, greeting, clock } = moment;
    const fullView = viewHeightFor(screen);
    const eye = mixVec3(
      eyeOnTree(moment, screen),
      eyeOfPerson(moment),
      inPerson,
    );
    const sun = sunOnScreen(time, screen);
    const perPixel = fullView / screen.height;
    const sunDisc: Vec3 = [
      (sun.x - screen.width / 2) * perPixel,
      (screen.height * HORIZON - sun.y) * perPixel,
      sun.radius * perPixel,
    ];
    return {
      eye,
      axes: cameraAxes(
        (who.heading + moment.turn) * inPerson,
        moment.tilt * inPerson,
      ),
      viewHeight: mix(fullView, Math.max(1.35, fullView), inPerson),
      sunDisc,
      lightDir: normalize([
        sunDisc[0] * 1.5,
        0.95 * Math.abs(time - 0.5) - 0.7,
        Math.max(sunDisc[1], 0) * 1.5 + 0.55,
      ]),
      daylight:
        mix(0.7, 1, smoothstep(0, 0.16, time)) *
        (1 - smoothstep(0.84, 0.97, time)),
      starlight: smoothstep(0.86, 1, time),
      glow: smoothstep(0.86, 1, time),
      haze: 1 - smoothstep(0.8, 0.94, time),
      growth: growthAt(time),
      flight: smoothstep(0.04, 0.72, dive),
      colours: coloursAt(time),
      figure: poseFigure({ who, greeting, clock, eye }),
      boat: [who.boat.x, who.boat.y, who.boat.heading],
    };
  };
}
