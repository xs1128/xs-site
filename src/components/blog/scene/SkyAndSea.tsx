'use client';

import { useEffect, useMemo } from 'react';
import type { RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { Object3D } from 'three';
import type { Atmosphere } from './atmosphere';
import { SEA_LEVEL } from './swell';

const INNER_RADIUS = 14;
const OUTER_RADIUS = 940;

/* A disc whose rings spread out with distance: fine waves up close, few
   triangles at the horizon. */
function createSeaGeometry(isLight: boolean): BufferGeometry {
  const spokes = isLight ? 110 : 170;
  const near = isLight ? 30 : 48;
  const far = isLight ? 42 : 66;
  const radii = [
    ...Array.from({ length: near }, (_, i) => (i / near) * INNER_RADIUS),
    ...Array.from(
      { length: far + 1 },
      (_, i) => INNER_RADIUS * Math.pow(OUTER_RADIUS / INNER_RADIUS, i / far),
    ),
  ];

  const positions: number[] = [];
  const indices: number[] = [];
  radii.forEach((radius, ring) => {
    for (let spoke = 0; spoke < spokes; spoke++) {
      const angle = ((spoke + (ring % 2) / 2) / spokes) * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      if (ring === radii.length - 1) continue;
      const next = (spoke + 1) % spokes;
      const a = ring * spokes + spoke;
      const b = ring * spokes + next;
      const c = a + spokes;
      const d = b + spokes;
      if (ring % 2) indices.push(a, b, d, a, d, c);
      else indices.push(a, b, c, b, d, c);
    }
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

interface SkyAndSeaProps {
  atmosphere: Atmosphere;
  cubeRef: RefObject<Object3D | null>;
  isLight: boolean;
  isStill: boolean;
}

export default function SkyAndSea({
  atmosphere,
  cubeRef,
  isLight,
  isStill,
}: SkyAndSeaProps) {
  const sea = useMemo(() => createSeaGeometry(isLight), [isLight]);
  useEffect(() => () => sea.dispose(), [sea]);

  useFrame((state, delta) => {
    // The sea holds the skeleton's pose until the intro begins.
    if (!isStill && atmosphere.ignition.hasBegun) {
      atmosphere.advance(delta);
      atmosphere.stir(state.pointer, state.camera);
    } else if (!isStill) atmosphere.rest();
    atmosphere.render(state.gl, state.camera, cubeRef.current, isStill);
  });

  return (
    <>
      <mesh material={atmosphere.dome} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[1, 32, 24]} />
      </mesh>
      <mesh
        geometry={sea}
        material={atmosphere.ocean}
        position={[0, SEA_LEVEL, 0]}
        frustumCulled={false}
      />
    </>
  );
}
