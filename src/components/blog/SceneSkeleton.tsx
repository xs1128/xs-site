'use client';

import { useLayoutEffect, useRef } from 'react';
import {
  CAMERA_FOV,
  CUBE_TURN,
  FACE_PARTS,
  PAPER,
  PAPER_HALOS,
  PAPER_SEA,
  PAPER_SUN,
  PAPER_SUN_RADIUS,
  PLANET_DIR,
  PLANET_RADIUS,
  cameraDistance,
  startZoom,
} from './scene/stage';
import { SEA_LEVEL, swellAt } from './scene/swell';
import styles from './sceneSkeleton.module.css';

type Stage = 'asleep' | 'awake';
type Exit = 'melt' | 'strike';
type Point = [number, number, number];
type Flat = [number, number];

/** The set is built in 1.75 s. The rest is time to look at it asleep. */
export const SHOW_MS = 2600;

/* melt: the paper fades into the same picture in WebGL, which then gets painted.
   strike: the set is cleared away and only the cube stays, for the plain scene. */
export const EXIT_ANIMATION_MS: Record<Exit, number> = {
  melt: 420,
  strike: 900,
};

const FOCAL = 0.5 / Math.tan((CAMERA_FOV * Math.PI) / 360);
const SIDES = [0, 90, 180, 270];
/** The boat floats behind this sheet of sea. */
const BOAT_BEHIND = 6;

const toPath = (points: Flat[]) =>
  `M${points.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join('L')}`;

/* Every shape is placed by the scene's own camera, in box heights from the
   centre, so the paper and the WebGL picture lie exactly on each other. */
function drawTheatre(isMobile: boolean) {
  const distance = cameraDistance(isMobile, true);
  const zoom = startZoom(isMobile, true) * FOCAL;
  const project = ([x, y, z]: Point): Flat => [
    (x * zoom) / (distance - z),
    (-y * zoom) / (distance - z),
  ];

  const sheets = PAPER_SEA.map(({ from }) => {
    if (from === -Infinity) return 'M-3 0L3 0L3 1L-3 1Z';
    const reach = (distance - from) * 1.3;
    const crest = Array.from({ length: 81 }, (_, i) => {
      const x = (i / 40 - 1) * reach;
      const [dx, height, dz] = swellAt(x, from, 0);
      return project([x + dx, SEA_LEVEL + height, from + dz]);
    });
    return `${toPath(crest)}L3 1L-3 1Z`;
  });

  /* Points on the sky around a direction, given in a tilted flat frame. */
  const onSky = (dir: Point, tilt: number, points: Flat[]) => {
    const [x, y, z] = dir;
    const flat = Math.hypot(x, z);
    const right: Point = [-z / flat, 0, x / flat];
    const up: Point = [(-x * y) / flat, flat, (-z * y) / flat];
    return toPath(
      points.map(([a, b]) => {
        const u = a * Math.cos(tilt) - b * Math.sin(tilt);
        const v = a * Math.sin(tilt) + b * Math.cos(tilt);
        return project(
          [0, 1, 2].map(
            (k) => 900 * (dir[k] + right[k] * u + up[k] * v),
          ) as Point,
        );
      }),
    );
  };
  const arc = (radius: number, squash = 1, from = 0, to = 2): Flat[] =>
    Array.from({ length: 49 }, (_, i) => {
      const a = (from + ((to - from) * i) / 48) * Math.PI;
      return [Math.cos(a) * radius, Math.sin(a) * radius * squash];
    });

  const disc = (radius: number) => onSky(PAPER_SUN, 0, arc(Math.tan(radius)));
  const planet = (points: Flat[]) =>
    onSky(
      PLANET_DIR,
      0.419,
      points.map(([a, b]) => [a * PLANET_RADIUS, b * PLANET_RADIUS]),
    );
  const stripe = (low: number, high: number) => {
    const edge = (y: number): Flat => [Math.sqrt(1 - y * y), y];
    const [a, b] = [edge(low), edge(high)];
    return planet([[-a[0], a[1]], a, b, [-b[0], b[1]]]);
  };

  return {
    sheets,
    sun: disc(PAPER_SUN_RADIUS),
    halos: PAPER_HALOS.map(disc),
    planet: planet(arc(1)),
    stripes: stripe(0.33, 0.51) + stripe(-0.52, -0.24),
    ring: planet(arc(2.05, 0.24)) + planet(arc(1.65, 0.24)),
    ringFront: planet([
      ...arc(2.05, 0.24, 1, 2),
      ...arc(1.65, 0.24, 1, 2).reverse(),
    ]),
  };
}

const drawings = new Map<boolean, ReturnType<typeof drawTheatre>>();
function drawingFor(isMobile: boolean) {
  let drawing = drawings.get(isMobile);
  if (!drawing) drawings.set(isMobile, (drawing = drawTheatre(isMobile)));
  return drawing;
}

function Sheet({
  className,
  style,
  children,
}: {
  className: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <svg
      className={`${styles.sheet} ${className}`}
      style={style}
      viewBox="-2 -0.5 4 1"
      preserveAspectRatio="xMidYMid slice"
    >
      {children}
    </svg>
  );
}

const PUFF =
  'M24 66C10 67 3 55 10 46C3 34 14 22 27 26C30 10 50 4 62 15C74 2 98 8 100 25C114 20 128 32 122 45C131 54 124 67 110 66Z';

/* A puffy paper cloud on a string: a shadow sheet, the cloud, a tinted belly. */
function Cloud() {
  return (
    <svg className={styles.cloud} viewBox="0 -200 134 276">
      <path d="M64 -200V14" stroke="#754853" strokeOpacity="0.45" />
      <path d={PUFF} transform="translate(4 6)" fill="#e9a57c" />
      <path d={PUFF} fill={PAPER.edge} />
      <path
        d="M24 66C14 66 7 60 7 53C16 60 26 58 31 51C38 61 54 62 62 53C70 63 88 62 94 52C102 60 115 60 124 52C126 60 120 66 110 66Z"
        fill="#f6dcc0"
      />
      <g className={styles.curls}>
        <path d="M22 44C20 35 32 31 35 39C37 45 29 48 28 42" />
        <path d="M80 27C78 16 94 13 97 23C99 32 87 35 86 27" />
        <path d="M46 19C49 14 55 14 58 18M109 34C113 34 116 37 116 41" />
      </g>
      <circle cx="48" cy="47" r="4.6" fill="#f0a48b" />
      <circle cx="82" cy="47" r="4.6" fill="#f0a48b" />
      <g className={styles.asleep}>
        <path d="M50 39q4 4 8 0M72 39q4 4 8 0M62 46q3 2.4 6 0" />
      </g>
      <g className={styles.awake}>
        <circle cx="54" cy="39" r="2.9" />
        <circle cx="76" cy="39" r="2.9" />
        <path d="M60.5 44h9a4.5 4.5 0 0 1-9 0Z" />
      </g>
    </svg>
  );
}

/* The skeleton is replaced while the scene loads. This keeps one clock across
   those copies, so nothing restarts. */
const HANDOFF_MS = 120;
let bootedAt = 0;
let lastSeenAt = -Infinity;

/* A paper theatre of the scene to come, with the cube asleep in it. Everything
   moves by transform or opacity only: compiling shaders blocks the main thread,
   and those two keep running without it. */
export default function SceneSkeleton({
  isMobile = false,
  isReplay = false,
  stage = 'asleep',
  exit,
}: {
  isMobile?: boolean;
  /** Starts from the top, even right after another copy. */
  isReplay?: boolean;
  stage?: Stage;
  exit?: Exit;
}) {
  const root = useRef<HTMLDivElement>(null);
  const cube = useRef<HTMLDivElement>(null);
  const art = drawingFor(isMobile);
  const focal = startZoom(isMobile, true) * FOCAL * 100;

  useLayoutEffect(() => {
    const now = performance.now();
    if (isReplay || now - lastSeenAt > HANDOFF_MS) bootedAt = now;
    root.current?.getAnimations({ subtree: true }).forEach((animation) => {
      const { target } = animation.effect as KeyframeEffect;
      // The cube follows the page clock, like the real one.
      animation.startTime = target === cube.current ? 0 : bootedAt;
    });
    return () => {
      lastSeenAt = performance.now();
    };
  }, [isReplay]);

  return (
    <div
      ref={root}
      aria-hidden="true"
      className={styles.root}
      data-stage={stage}
      data-exit={exit}
      style={
        {
          '--focal': `${focal}cqh`,
          '--half': `${focal / cameraDistance(isMobile, true)}cqh`,
          '--turn': `${(2 * Math.PI) / CUBE_TURN}s`,
          '--paper': PAPER.sky,
          '--edge': PAPER.edge,
        } as React.CSSProperties
      }
    >
      <div className={styles.sky}>
        <Sheet className={styles.halo}>
          <path d={art.halos[0]} fill={PAPER.halo[0]} />
          <path d={art.halos[1]} fill={PAPER.halo[1]} />
        </Sheet>
        <Sheet className={styles.sun}>
          <path d={art.sun} fill={PAPER.sun} />
        </Sheet>
        <Sheet className={styles.planet}>
          <path d={art.ring} fill={PAPER.ring} fillRule="evenodd" />
          <path d={art.planet} fill={PAPER.planet} />
          <path d={art.stripes} fill={PAPER.stripe} />
          <path d={art.ringFront} fill={PAPER.ring} />
        </Sheet>
        <Cloud />
        <Cloud />
      </div>

      <div className={styles.sea}>
        {art.sheets.map((sheet, i) => (
          <div key={sheet} className={styles.layer}>
            {i === BOAT_BEHIND && (
              <div className={styles.voyage}>
                <svg className={styles.boat} viewBox="0 0 60 44">
                  <path d="M30 2L44 26H16Z" fill={PAPER.edge} />
                  <path d="M30 2L44 26H30Z" fill="#e6d6bb" />
                  <path d="M2 24L30 32L58 24L46 43H14Z" fill={PAPER.edge} />
                  <path d="M30 32L58 24L46 43H30Z" fill="#e6d6bb" />
                </svg>
              </div>
            )}
            <Sheet
              className={i ? styles.wave : ''}
              // Each sheet rocks in its own time, near ones more.
              style={
                {
                  '--sway': `${0.12 * i}cqh`,
                  animationDuration: `${3.4 + ((i * 7) % 5) * 0.45}s`,
                  animationDelay: `${-i * 1.3}s`,
                } as React.CSSProperties
              }
            >
              <path
                d={sheet}
                fill={PAPER_SEA[i].color}
                stroke={PAPER.edge}
                strokeOpacity={i ? 0.75 : 0}
              />
            </Sheet>
          </div>
        ))}
      </div>

      <div className={styles.space}>
        <div ref={cube} className={styles.cube}>
          {SIDES.map((angle) => (
            <div
              key={angle}
              className={styles.side}
              style={{
                transform: `rotateY(${angle}deg) translateZ(var(--half))`,
              }}
            >
              <svg viewBox="0 0 100 100">
                <g className={styles.asleep}>
                  <path d="M25 47q8 8 16 0M59 47q8 8 16 0M46 61q4 3 8 0" />
                </g>
                <g className={styles.awake}>
                  {FACE_PARTS.map(([x, y, rx, ry]) => (
                    <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} />
                  ))}
                </g>
              </svg>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.snores}>
        <span>z</span>
        <span>z</span>
        <span>z</span>
      </div>

      <div className={styles.grain} />
    </div>
  );
}
