import {
  add,
  clamp,
  dot,
  length,
  mix,
  mixVec3,
  normalize,
  smoothstep,
  subtract,
  wrapAngle,
  type Vec3,
} from './math';
import { PERSON } from './measures';
import { STRIDE, type Wanderer } from './wanderer';

const { PI, atan2, cos, hypot, max, min, sin } = Math;
const { height } = PERSON;

export const MATERIALS = [
  'coat',
  'trousers',
  'boots',
  'head',
  'pack',
  'scarf',
  'hat',
] as const;
type Material = (typeof MATERIALS)[number];

const FACE_RADIUS = 0.047;
const part = (material: Material, from: number, to = from) => ({
  material: MATERIALS.indexOf(material),
  from: from * height,
  to: to * height,
});

export const BODY = {
  chest: part('coat', 0.055, 0.064),
  shoulders: part('coat', 0.042),
  leftSkirt: part('coat', 0.056, 0.068),
  rightSkirt: part('coat', 0.056, 0.068),
  leftUpperArm: part('coat', 0.036, 0.031),
  rightUpperArm: part('coat', 0.036, 0.031),
  leftForearm: part('coat', 0.031, 0.029),
  rightForearm: part('coat', 0.031, 0.029),
  leftHand: part('head', 0.02, 0.017),
  rightHand: part('head', 0.02, 0.017),
  leftThigh: part('trousers', 0.046, 0.036),
  rightThigh: part('trousers', 0.046, 0.036),
  leftShin: part('trousers', 0.036, 0.029),
  rightShin: part('trousers', 0.036, 0.029),
  leftBoot: part('boots', 0.033, 0.026),
  rightBoot: part('boots', 0.033, 0.026),
  face: part('head', FACE_RADIUS, 0.052),
  pack: part('pack', 0.056, 0.05),
  bedroll: part('trousers', 0.024),
  scarf: part('scarf', 0.038, 0.036),
  scarfTail: part('scarf', 0.021, 0.018),
  scarfTip: part('scarf', 0.018, 0.013),
  hat: part('hat', 0.05, 0.043),
};
export type BodyPart = keyof typeof BODY;
export const BODY_PARTS = Object.keys(BODY) as BodyPart[];
export const BRIM_RADIUS = 0.1 * height;

type Bone = readonly [Vec3, Vec3];

export interface Figure {
  bones: Float32Array;
  bounds: readonly [number, number, number, number];
  crown: Vec3;
  gaze: Vec3;
  chest: readonly [number, number];
}

export interface Pose {
  who: Pick<
    Wanderer,
    'x' | 'y' | 'heading' | 'walked' | 'speed' | 'turning' | 'lean'
  >;
  greeting: number;
  clock: number;
  eye: Vec3;
}

export function bendLimb(
  from: Vec3,
  to: Vec3,
  upper: number,
  lower: number,
  towards: Vec3,
): [joint: Vec3, end: Vec3] {
  const way = subtract(to, from);
  const reach = min(length(way), (upper + lower) * 0.998);
  const direction = normalize(way);
  const along = (upper ** 2 - lower ** 2 + reach ** 2) / (2 * max(reach, 1e-4));
  const out = Math.sqrt(max(0, upper ** 2 - along ** 2));
  const side = normalize(add(towards, direction, -dot(towards, direction)));
  return [
    add(add(from, direction, along), side, out),
    add(from, direction, reach),
  ];
}

export function footfall(beat: number, side: number) {
  const phase = beat - (side > 0 ? 1 : 0) + 1;
  const at = phase - Math.floor(phase / 2) * 2 - 1;
  const swing = ((at < -0.5 ? at + 2 : at) - 0.6) / 0.9;
  if (swing < 0 || swing > 1)
    return {
      ahead: -at,
      up: 0,
      tip: 0.75 * smoothstep(0.2, 0.6, at) - 0.28 * smoothstep(-0.3, -0.5, at),
    };
  return {
    ahead: mix(-0.6, 0.5, smoothstep(0, 1, swing)),
    up: sin(PI * swing) ** 1.4 * 0.06,
    tip: mix(0.75, -0.28, smoothstep(0, 0.85, swing)),
  };
}

function boundsOf(bones: Float32Array): Figure['bounds'] {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  bones.forEach((value, i) => {
    low[i % 3] = min(low[i % 3], value);
    high[i % 3] = max(high[i % 3], value);
  });
  const [x, y, z] = low.map((value, i) => (value + high[i]) / 2);
  let radius = 0;
  for (let i = 0; i < bones.length; i += 3)
    radius = max(
      radius,
      hypot(bones[i] - x, bones[i + 1] - y, bones[i + 2] - z),
    );
  return [x, y, z, radius + BRIM_RADIUS];
}

export function poseFigure({ who, greeting, clock, eye }: Pose): Figure {
  const { lean } = who;
  const toVisitor = wrapAngle(
    atan2(eye[0] - who.x, eye[1] - who.y) - who.heading,
  );
  const heading = who.heading + toVisitor * 0.8 * greeting;
  const [forwardX, forwardY] = [sin(heading), cos(heading)];
  const towards = (right: number, ahead: number, up: number): Vec3 => [
    (forwardY * right + forwardX * ahead) * height,
    (-forwardX * right + forwardY * ahead) * height,
    up * height,
  ];

  const ground: Vec3 = [who.x, who.y, 0];
  const beat = who.walked / STRIDE + greeting * 2;
  const striding = smoothstep(0, 0.4, Math.abs(who.speed));
  const stepping = max(striding, who.turning, 4 * greeting * (1 - greeting));
  const standing = 1 - stepping;
  const feet = [footfall(beat, -1), footfall(beat, 1)];
  const breath = sin(clock * 1.7) * 0.0035;
  const sway =
    cos(beat * PI) * -0.014 * stepping + sin(clock * 0.43) * 0.016 * standing;
  const dip =
    (0.5 - 0.5 * cos(beat * 2 * PI)) * (0.014 * stepping + 0.022 * striding);
  const twist = (feet[1].ahead - feet[0].ahead) * striding;

  const pelvis = add(
    ground,
    towards(sway, -0.05 * lean, 0.522 - dip - 0.07 * lean),
  );
  const tilt = 0.05 * striding + 0.42 * lean - 0.03 * standing;
  const spine = normalize(towards(-sway * 0.8, sin(tilt), cos(tilt)));
  const upSpine = (share: number) => add(pelvis, spine, share * height);
  const chest = upSpine(0.235 + breath);
  const neck = upSpine(0.335 + breath);

  const poseLeg = (side: -1 | 1) => {
    const { ahead, up, tip } = feet[side < 0 ? 0 : 1];
    const hip = add(
      pelvis,
      towards(side * 0.044, -side * twist * 0.012, -0.01),
    );
    const tipped = tip * stepping;
    const heel = max(0, sin(tipped));
    const foot = add(
      ground,
      towards(
        side * mix(0.055, 0.045, striding),
        ahead * (STRIDE / height) * striding +
          side * 0.018 * standing -
          0.02 +
          0.02 * heel -
          side * 0.12 * lean,
        0.034 + up * stepping + heel * 0.095,
      ),
    );
    const [knee, ankle] = bendLimb(
      hip,
      foot,
      0.245 * height,
      0.24 * height,
      towards(side * 0.12, 1, 0),
    );
    const toe = add(
      ankle,
      towards(side * 0.014, cos(tipped) * 0.085, -sin(tipped) * 0.085 - 0.006),
    );
    const hem: Vec3 = [
      mix(hip[0], knee[0], 0.5),
      mix(hip[1], knee[1], 0.5),
      mix(hip[2], knee[2], 0.7),
    ];
    return {
      skirt: [add(hip, towards(0, 0, 0.03)), hem] as Bone,
      thigh: [hip, knee] as Bone,
      shin: [knee, ankle] as Bone,
      boot: [ankle, toe] as Bone,
    };
  };

  const poseArm = (side: -1 | 1) => {
    const shoulder = add(
      upSpine(0.292 + breath),
      towards(side * 0.088, side * twist * -0.022, 0),
    );
    const swing = sin((beat - (side > 0 ? 1 : 0)) * PI) * 0.13 * striding;
    let hand = add(
      shoulder,
      towards(side * 0.045 - sway, 0.025 + swing, -0.292 + max(0, swing) * 0.5),
    );
    let elbowWay = towards(side * 0.35, -1, -0.1);
    if (lean > 0) {
      const onBoat = add(ground, towards(side * 0.07, 0.27, 0.5));
      hand = mixVec3(hand, onBoat, lean);
      elbowWay = mixVec3(elbowWay, towards(side, -0.3, -0.6), lean);
    }
    if (greeting > 0 && side > 0) {
      const wave = add(
        shoulder,
        towards(0.13 + sin(clock * 8.5) * 0.06, 0.05, 0.235),
      );
      hand = mixVec3(hand, wave, greeting);
      elbowWay = mixVec3(elbowWay, towards(1, -0.1, -0.6), greeting);
    }
    const [elbow, wrist] = bendLimb(
      shoulder,
      hand,
      0.158 * height,
      0.142 * height,
      elbowWay,
    );
    const fingers = add(
      wrist,
      normalize(subtract(wrist, elbow)),
      0.03 * height,
    );
    return {
      shoulder,
      upper: [shoulder, elbow] as Bone,
      forearm: [elbow, wrist] as Bone,
      hand: [wrist, fingers] as Bone,
    };
  };

  const lookAbout = () => {
    const fromTree = hypot(who.x, who.y);
    const facingTree =
      fromTree > 0.3 ? -(who.x * forwardX + who.y * forwardY) / fromTree : 0;
    const awe = smoothstep(0.8, 0.98, facingTree) * standing;
    const wandering = sin(clock * 0.37) * 0.55 + sin(clock * 0.83 + 1) * 0.2;
    const yaw = wandering * standing * (1 - 0.7 * awe);
    const pitch = 0.42 * awe - 0.05 * striding - 0.15 * lean;
    if (greeting === 0) return [yaw, pitch];
    const [x, y, z] = subtract(eye, neck);
    return [
      mix(yaw, clamp(wrapAngle(atan2(x, y) - heading), -1.3, 1.3), greeting),
      mix(pitch, atan2(z, hypot(x, y)), greeting),
    ];
  };
  const [yaw, pitch] = lookAbout();
  const [lookX, lookY] = [sin(heading + yaw), cos(heading + yaw)];
  const gaze: Vec3 = [lookX * cos(pitch), lookY * cos(pitch), sin(pitch)];
  const crown = normalize([
    -lookX * sin(pitch),
    -lookY * sin(pitch),
    cos(pitch),
  ]);
  const onHead = (up: number, ahead: number) =>
    add(add(neck, crown, up * height), gaze, ahead * height);

  const gust = sin(clock * 2.3) * 0.5 + sin(clock * 3.7 + 1) * 0.3;
  const blow = (rise: number, delay: number): Vec3 =>
    add(
      [
        0.05 * height,
        (sin(clock * 5.1 - delay) * 0.03 - 0.02) * height,
        (rise + gust * 0.018) * height,
      ],
      towards(0, -0.028 - 0.035 * striding, 0),
    );
  const knot = add(neck, towards(0.01, -0.04, 0.004));
  const tail = add(knot, blow(-0.05 + 0.02 * striding, 0));
  const tip = add(tail, blow(-0.062 + 0.035 * striding, 1.4));
  const onBack = (up: number, back: number, right = 0) =>
    add(upSpine(up), towards(right, -back, 0));

  const [leftLeg, rightLeg] = [poseLeg(-1), poseLeg(1)];
  const [leftArm, rightArm] = [poseArm(-1), poseArm(1)];
  const skeleton: Record<BodyPart, Bone> = {
    chest: [upSpine(0.01), chest],
    shoulders: [leftArm.shoulder, rightArm.shoulder],
    leftSkirt: leftLeg.skirt,
    rightSkirt: rightLeg.skirt,
    leftUpperArm: leftArm.upper,
    rightUpperArm: rightArm.upper,
    leftForearm: leftArm.forearm,
    rightForearm: rightArm.forearm,
    leftHand: leftArm.hand,
    rightHand: rightArm.hand,
    leftThigh: leftLeg.thigh,
    rightThigh: rightLeg.thigh,
    leftShin: leftLeg.shin,
    rightShin: rightLeg.shin,
    leftBoot: leftLeg.boot,
    rightBoot: rightLeg.boot,
    face: [onHead(0.058, 0.016), onHead(0.092, 0.006)],
    pack: [onBack(0.115, 0.088), onBack(0.25, 0.088)],
    bedroll: [onBack(0.318, 0.095, -0.066), onBack(0.318, 0.095, 0.066)],
    scarf: [add(neck, towards(0, 0.006, 0)), add(neck, towards(0, 0, 0.018))],
    scarfTail: [knot, tail],
    scarfTip: [tail, tip],
    hat: [onHead(0.114, 0), onHead(0.158, -0.004)],
  };
  const bones = new Float32Array(
    BODY_PARTS.flatMap((name) => skeleton[name].flat()),
  );
  return {
    bones,
    bounds: boundsOf(bones),
    crown,
    gaze,
    chest: [forwardX, forwardY],
  };
}
