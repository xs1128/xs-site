'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { createSandRenderer } from './SandRenderer';
import { createSandGrid, part, plough, settle, slide } from './sand-grid';
import {
  getLetterFields,
  LETTERS,
  MARK,
  prepareLetterFields,
} from './sand-mark';

// Where the letters rest, clear of the headline.
function markHome(width: number, height: number) {
  const [x, y, wide] =
    width <= 640
      ? [width * 0.62, height * 0.47, Math.min(250, width * 0.6)]
      : width <= 1000
        ? [width * 0.72, height * 0.56, 260]
        : [width * 0.78, height * 0.52, Math.min(330, width * 0.21)];
  return { x, y, scale: wide / MARK.width };
}

// The pointer's tip, in px.
const TIP = { radius: 32, depth: 13 };
const CUE = { wait: 900, every: 10000, draw: 1300 };
// Whoever has pressed the sand knows it can be touched.
let learned = false;

// The hero's backdrop: raked sand around an X and an S. Still until it is
// touched, so it needs no pause button and draws no frames at rest. The pointer
// digs a groove, each letter ploughs through when dragged (and shoves the other
// one aside), and then the sand levels out and is raked again. Until
// it is pressed, a fingertip draws a short groove now and then, to show that it
// can be touched.
export function SandGarden() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handlesRef = useRef<HTMLDivElement>(null);
  const fingerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let here = true;
    prepareLetterFields().then(() => here && setReady(true));
    return () => {
      here = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const handles = [...(handlesRef.current?.children ?? [])] as HTMLElement[];
    const finger = fingerRef.current;
    const hero = canvas?.closest('header');
    if (!ready || !canvas || !finger || !handles.length || !hero) return;
    let renderer = createSandRenderer(canvas);
    let grid: ReturnType<typeof createSandGrid> | null = null;
    let home = markHome(0, 0);
    const letters = LETTERS.map((shape, i) => ({
      ...shape,
      handle: handles[i],
      flow: getLetterFields()[i].flow,
      x: 0,
      y: 0,
      homeX: 0,
      homeY: 0,
      speedX: 0,
      speedY: 0,
      // Close enough to a circle for one letter to push the other.
      reach: (shape.width + shape.height) * 0.22,
    }));
    // The hand trails the pointer a little, so the sand feels heavy.
    let pointer: { x: number; y: number } | null = null;
    const hand = { x: 0, y: 0 };
    let grab: {
      id: number;
      letter: (typeof letters)[number];
      x: number;
      y: number;
    } | null = null;
    let dent: { x: number; y: number; grown: number } | null = null;
    let cue: { start: number; x: number; y: number } | null = null;
    let touched = 0;
    let frame: number | null = null;
    let previous = 0;

    const place = () => {
      for (const { handle, x, y, width, height } of letters)
        handle.style.transform = `translate(${x - (width * home.scale) / 2}px, ${y - (height * home.scale) / 2}px)`;
    };
    const paint = () => {
      if (!renderer || !grid) return;
      renderer.draw(grid, letters, home.scale);
      canvas.dataset.ready = 'true';
    };
    // A shallow wave under the letters.
    const cuePath = (t: number) => ({
      x: home.x + (t - 0.5) * MARK.width * home.scale * 1.05,
      y:
        home.y +
        MARK.height * home.scale * 0.5 +
        54 +
        Math.sin(t * Math.PI * 2) * 9,
    });
    let cueTimer: ReturnType<typeof setTimeout> | undefined;
    const planCue = (delay: number) => {
      clearTimeout(cueTimer);
      if (!reducedMotion && !learned) cueTimer = setTimeout(startCue, delay);
    };
    const startCue = () => {
      planCue(CUE.every);
      // Only for someone who is looking at the sand and is not touching it.
      if (!renderer || document.hidden || window.scrollY > 80) return;
      const start = cuePath(0);
      finger.style.transform = `translate(${start.x}px, ${start.y}px)`;
      finger.dataset.shown = 'true';
      cue = { start: performance.now() + 250, ...start };
      wake();
    };
    const endCue = () => {
      cue = null;
      delete finger.dataset.shown;
    };
    const tick = (time: number) => {
      frame = null;
      const sand = grid;
      if (!sand) return;
      const passed = Math.max((time - previous) / 1000, 0.001);
      // Long steps would throw the letters; settling can take them in full.
      const seconds = Math.min(passed, 0.05);
      previous = time;
      let moving = false;

      if (pointer) {
        const follow = 1 - Math.exp(-seconds * 16);
        const [x, y] = [
          (pointer.x - hand.x) * follow,
          (pointer.y - hand.y) * follow,
        ];
        hand.x += x;
        hand.y += y;
        if (Math.hypot(x, y) > 0.05) {
          moving = true;
          if (!grab)
            plough(
              sand,
              hand.x - x,
              hand.y - y,
              hand.x,
              hand.y,
              TIP.radius,
              TIP.depth,
            );
        }
      }
      const before = letters.map(({ x, y }) => ({ x, y }));
      for (const letter of letters) {
        const { x, y, homeX, homeY } = letter;
        if (grab?.letter === letter) {
          letter.x = hand.x - grab.x;
          letter.y = hand.y - grab.y;
          letter.speedX = (letter.x - x) / seconds;
          letter.speedY = (letter.y - y) / seconds;
          continue;
        }
        letter.speedX += ((homeX - x) * 26 - letter.speedX * 7) * seconds;
        letter.speedY += ((homeY - y) * 26 - letter.speedY * 7) * seconds;
        letter.x += letter.speedX * seconds;
        letter.y += letter.speedY * seconds;
        const off = Math.hypot(homeX - letter.x, homeY - letter.y);
        if (off < 0.1 && Math.hypot(letter.speedX, letter.speedY) < 1) {
          Object.assign(letter, { x: homeX, y: homeY, speedX: 0, speedY: 0 });
        }
      }
      if (grab) {
        // Only a held letter pushes. Let go, and they may slide past each other
        // on the way home, so they can never block one another.
        for (const letter of letters) {
          if (letter === grab.letter) continue;
          const [x, y] = [letter.x - grab.letter.x, letter.y - grab.letter.y];
          const apart = Math.hypot(x, y) || 1;
          const least = (letter.reach + grab.letter.reach) * home.scale;
          if (apart >= least) continue;
          letter.x = grab.letter.x + (x / apart) * least;
          letter.y = grab.letter.y + (y / apart) * least;
          letter.speedX = letter.speedY = 0;
        }
      }
      letters.forEach((letter, i) => {
        const [x, y] = [letter.x - before[i].x, letter.y - before[i].y];
        if (Math.hypot(x, y) > 0.05) {
          for (const [footX, footY] of letter.feet) {
            const [dx, dy] = [footX * home.scale, footY * home.scale];
            plough(
              sand,
              before[i].x + dx,
              before[i].y + dy,
              letter.x + dx,
              letter.y + dy,
              21 * home.scale,
              9 * home.scale,
            );
          }
          touched = time;
        }
        if (
          letter !== grab?.letter &&
          (letter.x !== letter.homeX || letter.y !== letter.homeY)
        )
          moving = true;
      });
      if (dent) {
        // A tap presses a dent that grows, fast and then slower.
        dent.grown += (1 - dent.grown) * Math.min(1, seconds * 12);
        const { x, y, grown } = dent;
        plough(sand, x, y, x, y, 10 + 40 * grown, 2 + 13 * grown);
        if (grown > 0.97) dent = null;
        moving = true;
      }

      if (cue) {
        const t = Math.min(1, (time - cue.start) / CUE.draw);
        const next = cuePath(t * t * (3 - 2 * t));
        if (t > 0)
          plough(sand, cue.x, cue.y, next.x, next.y, TIP.radius, TIP.depth);
        Object.assign(cue, next);
        finger.style.transform = `translate(${next.x}px, ${next.y}px)`;
        // Raked over soon after: nobody asked for this groove.
        touched = time - 1100;
        if (t === 1) endCue();
        moving = true;
      }

      slide(sand);
      slide(sand);
      const resting = time - touched > 1400;
      const left = settle(sand, resting ? Math.exp(-passed * 1.8) : 1);
      paint();
      place();
      if (moving || left) frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      touched = performance.now();
      if (frame !== null) return;
      previous = touched;
      frame = requestAnimationFrame(tick);
    };

    const spot = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const stopCues = () => {
      learned = true;
      clearTimeout(cueTimer);
      endCue();
    };
    const move = (event: PointerEvent) => {
      endCue();
      planCue(CUE.every);
      const next = spot(event);
      if (!pointer) Object.assign(hand, next);
      pointer = next;
      wake();
    };
    const press = (event: PointerEvent) => {
      if (event.button !== 0 || grab) return;
      stopCues();
      const next = spot(event);
      pointer = next;
      Object.assign(hand, next);
      const letter = letters.find(({ handle }) => handle === event.target);
      if (letter) {
        grab = {
          id: event.pointerId,
          letter,
          x: next.x - letter.x,
          y: next.y - letter.y,
        };
        letter.handle.setPointerCapture(event.pointerId);
        letter.handle.dataset.held = 'true';
      }
      wake();
    };
    const release = (event: PointerEvent) => {
      if (grab?.id === event.pointerId) {
        delete grab.letter.handle.dataset.held;
        grab = null;
      }
      if (event.pointerType === 'touch') pointer = null;
      wake();
    };
    const tap = (event: MouseEvent) => {
      if (event.target !== canvas) return;
      const box = canvas.getBoundingClientRect();
      dent = {
        x: event.clientX - box.left,
        y: event.clientY - box.top,
        grown: 0,
      };
      wake();
    };
    const leave = () => {
      if (!grab) pointer = null;
    };

    const resize = () => {
      const [width, height] = [canvas.clientWidth, canvas.clientHeight];
      if (!width || !height) return;
      grid = createSandGrid(width, height);
      home = markHome(width, height);
      letters.forEach((letter, i) => {
        letter.x = letter.homeX = home.x + LETTERS[i].x * home.scale;
        letter.y = letter.homeY = home.y + LETTERS[i].y * home.scale;
        letter.speedX = letter.speedY = 0;
        letter.handle.style.width = `${letter.width * home.scale}px`;
        letter.handle.style.height = `${letter.height * home.scale}px`;
      });
      part(grid, letters, home.scale);
      renderer?.resize(width, height, grid);
      // Resizing clears the canvas: redraw before the next paint.
      paint();
      place();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      renderer = null;
      delete canvas.dataset.ready;
    };
    const restored = () => {
      renderer = createSandRenderer(canvas);
      resize();
    };

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(canvas);
    const events = new AbortController();
    const options = { signal: events.signal };
    canvas.addEventListener('webglcontextlost', lost, options);
    canvas.addEventListener('webglcontextrestored', restored, options);
    planCue(CUE.wait);
    if (!reducedMotion) {
      hero.addEventListener('pointermove', move, options);
      hero.addEventListener('pointerdown', press, options);
      hero.addEventListener('pointerup', release, options);
      hero.addEventListener('pointercancel', release, options);
      hero.addEventListener('pointerleave', leave, options);
      hero.addEventListener('click', tap, options);
      // WCAG 2.2.2: motion that repeats needs a way to stop it by keyboard too.
      window.addEventListener('keydown', stopCues, options);
    }
    return () => {
      clearTimeout(cueTimer);
      delete finger.dataset.shown;
      if (frame !== null) cancelAnimationFrame(frame);
      renderer?.dispose();
      sizeObserver.disconnect();
      events.abort();
    };
  }, [ready, reducedMotion]);

  return (
    <div className="projects-sand" aria-hidden="true">
      <canvas ref={canvasRef} className="projects-sand__canvas" />
      <div ref={handlesRef}>
        <div className="projects-sand__letter" />
        <div className="projects-sand__letter" />
      </div>
      <div ref={fingerRef} className="projects-sand__finger" />
    </div>
  );
}
