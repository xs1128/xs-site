import {
  DAY_SHARE,
  MORNING,
  createScenery,
  letterPullAt,
  screenToWater,
  timeAtSunX,
  type Moment,
} from './camera';
import { openContext } from './context';
import { createFigure } from './figure';
import { createHand } from './hand';
import type { Grown, Seeds } from './mangrove.worker';
import { approach, clamp, wrapAngle } from './math';
import { createOverlay, type DayElements } from './overlay';
import { createQualityControl, type Quality } from './quality';
import { createRaft, type Raft, type Stir } from './raft';
import type { DayRenderer } from './renderer';
import { createRipples } from './ripples';
import { createWanderer, roam, stirOf, wander } from './wanderer';

const FRAME = 1000 / 60;
const SHORTEST_FRAME = 10;
const SHORTEST_CALM_FRAME = 28;
const LONGEST_FRAME = 250;
const LONGEST_STEP = 0.05;
const STEPS_TO_SETTLE = 160;
const CALM_AFTER = 1500;
const LAST_LIGHT = 0.86;
const SCROLL_EASE = 0.08;
const LOOK_AHEAD = 0.1;
const SMALL_SCREEN = 700;

const VIEW_EASES = {
  inPerson: 0.32,
  stepBack: 0.25,
  greeting: 0.25,
  turn: 0.08,
  tilt: 0.08,
};
type ViewKey = keyof typeof VIEW_EASES;
const VIEW_KEYS = Object.keys(VIEW_EASES) as ViewKey[];

export interface View {
  inPerson: boolean;
  steppedBack: boolean;
  paused: boolean;
  noticed: boolean;
  turn: number;
  tilt: number;
}

export interface DayControls {
  setView(change: Partial<View>): void;
  sunTime(): number;
  moveSun(time: number): void;
  moveSunToX(x: number): void;
  destroy(): void;
}

export interface DayOptions {
  reducedMotion: boolean;
  onHidden(): void;
  onContextLost(): void;
  onUnavailable(): void;
}

const nextFrame = () => new Promise(requestAnimationFrame);

function growInWorker(seeds: Seeds, signal: AbortSignal) {
  const worker = new Worker(new URL('./mangrove.worker.ts', import.meta.url), {
    type: 'module',
  });
  return new Promise<Grown>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Grown>) => resolve(data);
    worker.onerror = reject;
    signal.addEventListener('abort', reject);
    worker.postMessage(seeds);
  }).finally(() => worker.terminate());
}

function readBrand() {
  const style = getComputedStyle(document.documentElement);
  const colour = (name: string) => style.getPropertyValue(name).trim();
  return {
    cream: colour('--color-landing-bg'),
    card: colour('--color-card-bg'),
    accent: colour('--color-accent'),
    charcoal: colour('--color-about-bg'),
  };
}

export function startDay(
  elements: DayElements,
  { reducedMotion, onHidden, onContextLost, onUnavailable }: DayOptions,
): DayControls {
  const { section, canvas } = elements;
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const composeScene = createScenery(readBrand());
  const overlay = createOverlay(elements);
  const quality = createQualityControl();
  const ripples = createRipples();
  const hand = createHand();
  const who = createWanderer();
  const figure = createFigure();
  const screen = { width: 1, height: 1 };
  const view: View = {
    inPerson: false,
    steppedBack: false,
    paused: reducedMotion,
    noticed: false,
    turn: 0,
    tilt: LOOK_AHEAD,
  };
  const moment: Moment = {
    time: 0,
    dive: 0,
    inPerson: 0,
    stepBack: 0,
    turn: 0,
    tilt: LOOK_AHEAD,
    who,
    greeting: 0,
    clock: 0,
  };

  let renderer: DayRenderer | null = null;
  let raft: Raft | null = null;
  let scene = composeScene(moment, screen);
  let goal = reducedMotion ? MORNING * DAY_SHARE : 0;
  let progress = goal;
  let pointer: { x: number; y: number } | null = null;
  let lastActivity = 0;
  let lastFrame = 0;
  let frame: number | null = null;
  let isVisible = true;
  let isDressed = false;
  let sizedFor: Quality | null = null;

  const ease = (seconds: number, duration: number) =>
    reducedMotion ? 1 : 1 - Math.exp(-seconds / duration);
  const isAlive = () => !view.paused && (view.inPerson || moment.dive < 1);
  const isGreeting = () => isAlive() && !view.inPerson && view.noticed;
  const viewGoals = (): Record<ViewKey, number> => ({
    inPerson: view.inPerson ? 1 : 0,
    stepBack: view.steppedBack ? 1 : 0,
    greeting: isGreeting() ? 1 : 0,
    turn: view.turn,
    tilt: view.steppedBack
      ? Math.max(-0.05, view.tilt - LOOK_AHEAD)
      : view.tilt,
  });
  const waterUnder = (point: { x: number; y: number } | null) =>
    point && moment.inPerson === 0 && moment.dive === 0
      ? screenToWater(scene, point, screen)
      : null;

  const scrollLength = () => section.offsetHeight - canvas.clientHeight;
  const readScroll = () => {
    if (reducedMotion) return;
    const scrolled = -section.getBoundingClientRect().top;
    goal = clamp(scrolled / Math.max(1, scrollLength()));
  };

  const followScroll = (seconds: number) => {
    progress = approach(progress, goal, ease(seconds, SCROLL_EASE), 0.0003);
    moment.time = Math.min(1, progress / DAY_SHARE);
    moment.dive = Math.max(0, (progress - DAY_SHARE) / (1 - DAY_SHARE));
  };

  const followView = (seconds: number) => {
    const goals = viewGoals();
    const isSettled = moment.inPerson === 0 || moment.inPerson === 1;
    if (isSettled && moment.inPerson !== goals.inPerson)
      who.heading = wrapAngle(who.heading);
    for (const key of VIEW_KEYS)
      moment[key] = approach(
        moment[key],
        goals[key],
        ease(seconds, VIEW_EASES[key]),
        0.001,
      );
    return VIEW_KEYS.every((key) => moment[key] === goals[key]);
  };

  const playWorld = (steps: number, step: number) => {
    if (!isAlive()) return;
    moment.clock += steps * step;
    ripples.age(steps * step);
    if (!who.plan.length) roam(who);
    const [eyeX, eyeY] = scene.eye;
    const visitor = isGreeting()
      ? Math.atan2(eyeX - who.x, eyeY - who.y)
      : null;
    for (let i = 0; i < steps; i++)
      for (const { x, y, strength } of wander(who, step, visitor))
        ripples.add(x, y, strength);
  };

  const findStirs = (seconds: number) => {
    const stirs: Stir[] = [];
    if (!isAlive()) return stirs;
    const water = waterUnder(pointer);
    const stir = hand.stir(water, seconds);
    if (stir) stirs.push(stir);
    if (water && hand.shedsRipple()) ripples.add(water.x, water.y, 0.5);
    const wading = stirOf(who);
    if (wading) stirs.push(wading);
    return stirs;
  };

  const floatLeaves = (steps: number, step: number, stirs: Stir[]) => {
    const now = {
      letterPull: letterPullAt(moment.time),
      growth: scene.growth,
      clock: moment.clock,
      stirs: reducedMotion ? [] : stirs,
    };
    let isDrifting = false;
    for (let i = 0; i < steps; i++) isDrifting = !!raft?.step(step, now);
    return isDrifting;
  };

  const draw = () => {
    if (!renderer) return;
    const { current } = quality;
    if (sizedFor !== current) {
      sizedFor = current;
      renderer.resize(screen.width, screen.height, current);
    }
    renderer.draw({ scene, clock: moment.clock, ripples, quality: current });
  };

  const tick = (now: number) => {
    frame = null;
    const passed = lastFrame ? now - lastFrame : FRAME;
    const isCalm =
      progress === goal &&
      now - lastActivity > CALM_AFTER &&
      moment.inPerson === (view.inPerson ? 1 : 0);
    const shortest = isCalm ? SHORTEST_CALM_FRAME : SHORTEST_FRAME;
    if (lastFrame && isAlive() && passed < shortest) return wake();
    lastFrame = now;
    if (passed < 1000) quality.frame(passed, isCalm ? 2 * FRAME : FRAME);

    const seconds = Math.min(passed, LONGEST_FRAME) / 1000;
    const steps = Math.ceil(seconds / LONGEST_STEP);
    const step = seconds / steps;
    followScroll(seconds);
    playWorld(steps, step);
    const isViewSettled = followView(seconds);
    scene = composeScene(moment, screen);
    if (isAlive() || !isDressed) {
      figure.move({ ...moment, eye: scene.eye }, seconds);
      isDressed = true;
    }
    overlay.update(scene, moment, screen);
    const stirs = findStirs(seconds);
    const settleAtOnce = reducedMotion && !isAlive();
    const isDrifting = settleAtOnce
      ? floatLeaves(STEPS_TO_SETTLE, LONGEST_STEP, [])
      : floatLeaves(steps, step, stirs);
    draw();

    const isResting =
      !isAlive() &&
      (settleAtOnce || !isDrifting) &&
      isViewSettled &&
      progress === goal;
    if (isResting) lastFrame = 0;
    else wake();
  };

  const wake = () => {
    if (frame === null && isVisible && renderer)
      frame = requestAnimationFrame(tick);
  };

  const moveSun = (time: number) => {
    const wanted = clamp(time, 0, reducedMotion ? LAST_LIGHT : 1) * DAY_SHARE;
    if (reducedMotion) goal = wanted;
    else {
      const top = section.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: top + wanted * scrollLength(),
        behavior: 'instant',
      });
      readScroll();
    }
    wake();
  };

  const measure = () => {
    screen.width = canvas.clientWidth || 1;
    screen.height = canvas.clientHeight || 1;
    sizedFor = null;
    readScroll();
    wake();
  };

  const trackPointer = (event: PointerEvent) => {
    const { left, top } = canvas.getBoundingClientRect();
    const point = { x: event.clientX - left, y: event.clientY - top };
    pointer = point.y < screen.height ? point : null;
    lastActivity = event.timeStamp;
  };
  const splash = () => {
    const water = view.paused ? null : waterUnder(pointer);
    if (!water) return;
    ripples.add(water.x, water.y, 1.4);
    raft?.splash(water.x, water.y);
  };

  const listen = () => {
    const passive = { passive: true, signal };
    addEventListener(
      'scroll',
      () => {
        readScroll();
        lastActivity = performance.now();
        if (progress !== goal) wake();
      },
      passive,
    );
    section.addEventListener('pointermove', trackPointer, passive);
    section.addEventListener(
      'pointerdown',
      (event) => {
        trackPointer(event);
        splash();
      },
      passive,
    );
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const)
      section.addEventListener(
        type,
        (event) => {
          if (type === 'pointerleave' || event.pointerType !== 'mouse')
            pointer = null;
        },
        passive,
      );
    canvas.addEventListener('webglcontextlost', onContextLost, { signal });
  };

  const sizes = new ResizeObserver(measure);
  const sight = new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    if (isVisible) wake();
    else onHidden();
  });

  const start = async () => {
    await nextFrame();
    if (signal.aborted) return;
    const gl = openContext(canvas);
    if (!gl) return onUnavailable();
    signal.addEventListener('abort', () =>
      gl.getExtension('WEBGL_lose_context')?.loseContext(),
    );
    const isSmall = Math.min(innerWidth, innerHeight) < SMALL_SCREEN;
    const [{ createDayRenderer }, { tree, letters }] = await Promise.all([
      import('./renderer'),
      growInWorker(
        isSmall
          ? { leaves: 9000, afloat: 1400 }
          : { leaves: 18000, afloat: 2600 },
        signal,
      ),
    ]);
    if (signal.aborted) return;
    raft = createRaft(letters);
    const created = await createDayRenderer(gl, {
      tree,
      raft,
      figure,
      leafScale: isSmall ? 1.35 : 1,
    });
    if (signal.aborted) return;
    renderer = created;
    measure();
    progress = goal;
    sizes.observe(canvas);
    sight.observe(section);
    section.toggleAttribute('data-ready', true);
  };

  listen();
  start().catch((error) => {
    if (signal.aborted) return;
    console.error(error);
    onUnavailable();
  });

  return {
    setView(change) {
      if (change.inPerson && !view.inPerson)
        Object.assign(view, { noticed: false, turn: 0, tilt: LOOK_AHEAD });
      Object.assign(view, change);
      wake();
    },
    sunTime: () => Math.min(1, goal / DAY_SHARE),
    moveSun,
    moveSunToX: (x) => moveSun(timeAtSunX(x, screen.width)),
    destroy() {
      lifetime.abort();
      if (frame !== null) cancelAnimationFrame(frame);
      sizes.disconnect();
      sight.disconnect();
      section.removeAttribute('data-ready');
    },
  };
}
