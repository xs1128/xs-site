'use client';

import { useEffect } from 'react';
import type { ComponentRef } from 'react';
import type { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import type { Ignition } from './ignition';

/* The paper has faded in over the old picture by now. */
const REWIND_AFTER_MS = 300;

/* Runs the intro clock and pulls the camera back. Mount it first, so the rest of
   the scene reads this frame's values. */
export default function IntroDirector({
  ignition,
  isLive,
  isStill,
  zoom,
}: {
  ignition: Ignition;
  isLive: boolean;
  isStill: boolean;
  zoom: number;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const get = useThree((state) => state.get);

  useEffect(() => {
    if (isStill) ignition.finish();
    else if (isLive) ignition.begin();
    else if (ignition.hasBegun) {
      const timer = setTimeout(() => {
        ignition.rewind();
        const controls = get().controls as ComponentRef<
          typeof OrbitControls
        > | null;
        if (!controls) return;
        // Damping off drops what is left of a spin.
        controls.enableDamping = false;
        controls.update();
        controls.reset();
        controls.enableDamping = true;
      }, REWIND_AFTER_MS);
      return () => clearTimeout(timer);
    }
    invalidate();
  }, [ignition, isLive, isStill, invalidate, get]);

  useFrame(({ camera }, delta) => {
    ignition.advance(delta);
    const next = zoom + (1 - zoom) * ignition.pullBack;
    if (!(camera instanceof PerspectiveCamera) || camera.zoom === next) return;
    camera.zoom = next;
    camera.updateProjectionMatrix();
  });

  return null;
}
