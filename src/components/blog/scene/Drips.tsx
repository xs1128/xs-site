'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Mesh } from 'three';
import type { Object3D } from 'three';
import type { RefObject } from 'react';
import type { Atmosphere } from './atmosphere';

const GRAVITY = 7;
const CUBE_BOTTOM = -1;
const FIRST_AFTER = 2.6;

/* Now and then a drop falls off the cube's lower edge. It is what starts the
   rings under the cube, so they have a visible cause. */
export default function Drips({
  atmosphere,
  cubeRef,
}: {
  atmosphere: Atmosphere;
  cubeRef: RefObject<Object3D | null>;
}) {
  const bead = useRef<Mesh>(null);
  const fall = useRef({ wait: FIRST_AFTER, speed: 0 });

  useFrame((_, delta) => {
    const drop = bead.current;
    const cube = cubeRef.current;
    if (!drop || !cube) return;
    if (!atmosphere.ignition.hasBegun) {
      drop.visible = false;
      return;
    }
    const step = Math.min(delta, 0.1);
    const state = fall.current;

    if (!drop.visible) {
      state.wait -= step;
      if (state.wait > 0) return;
      // Any point along one of the four lower edges.
      const along = Math.random() * 2 - 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      drop.position.set(Math.random() < 0.5 ? along : side, CUBE_BOTTOM, side);
      cube.localToWorld(drop.position);
      state.speed = 0;
      drop.visible = true;
    }

    state.speed += GRAVITY * step;
    drop.position.y -= state.speed * step;
    drop.scale.set(1, 1 + state.speed * 0.25, 1);
    const { x, y, z } = drop.position;
    if (y > atmosphere.seaHeightAt(x, z)) return;
    drop.visible = false;
    state.wait = 0.7 + Math.random() * 2.2;
    atmosphere.ripples.drop(x, z, 0.22 + Math.random() * 0.12, 0.2);
  });

  return (
    <mesh ref={bead} visible={false}>
      <sphereGeometry args={[0.028, 10, 8]} />
      <meshPhongMaterial color="#bfe6f2" shininess={120} specular="#ffffff" />
    </mesh>
  );
}
