'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { Ignition } from './ignition';

const IDLE_FPS = 30;
const ACTIVE_MS = 1200;
const SETTLE_MS = 1500;
const WARMUP_MS = 1500;
const SLOW_FRAME_MS = 26;
const SAMPLE_FRAMES = 45;
const MIN_DPR = 0.75;

/* Decides when to draw: full speed in the intro and while the visitor plays,
   30 fps while they only look, and nothing once a reduced-motion scene has
   settled. A GPU that still cannot keep up gets fewer pixels. */
export default function FrameGovernor({
  ignition,
  isStill,
  onPixelRatio,
}: {
  ignition: Ignition;
  isStill: boolean;
  onPixelRatio: (ratio: number) => void;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const canvas = useThree((state) => state.gl.domElement);
  const frameloop = useThree((state) => state.frameloop);
  const get = useThree((state) => state.get);

  useEffect(() => {
    if (frameloop === 'never') return;

    const started = performance.now();
    let frame = 0;
    let lastTick = started;
    let lastDraw = 0;
    let activeUntil = 0;
    let ticks = 0;
    let slowness = 0;

    const tick = (now: number) => {
      if (isStill && now - started > SETTLE_MS) return;
      frame = requestAnimationFrame(tick);

      if (now - started > WARMUP_MS) {
        // A long gap is a hidden tab or a page hiccup, not a slow GPU.
        slowness += Math.min(now - lastTick, 200);
        if (++ticks === SAMPLE_FRAMES) {
          const { viewport } = get();
          if (slowness / ticks > SLOW_FRAME_MS && viewport.dpr > MIN_DPR)
            onPixelRatio(Math.max(MIN_DPR, viewport.dpr * 0.75));
          ticks = 0;
          slowness = 0;
        }
      }
      lastTick = now;

      if (now < activeUntil || ignition.isRunning) {
        // One request per tick lands every second frame, so stay one ahead.
        if (get().internal.frames < 2) invalidate(2);
        return;
      }
      if (now - lastDraw < 1000 / IDLE_FPS - 4) return;
      lastDraw = now;
      invalidate();
    };

    const wake = () => {
      activeUntil = performance.now() + ACTIVE_MS;
    };
    const events = ['pointerdown', 'pointermove', 'wheel'] as const;
    events.forEach((name) =>
      canvas.addEventListener(name, wake, { passive: true }),
    );
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      events.forEach((name) => canvas.removeEventListener(name, wake));
    };
  }, [invalidate, canvas, frameloop, get, ignition, isStill, onPixelRatio]);

  return null;
}
