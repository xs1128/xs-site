'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CircleGeometry, Color, MeshBasicMaterial } from 'three';
import type { Group } from 'three';
import type { Ignition } from './ignition';
import { FACE_PARTS } from './stage';

const SIDES = [0, 1, 2, 3].map((side) => (side * Math.PI) / 2);
const noRaycast = () => null;

/* The awake face from the paper theatre. It watches the paint spread, blinks,
   and makes way for the labels. */
export default function CubeFace({ ignition }: { ignition: Ignition }) {
  const group = useRef<Group>(null);
  const ink = useMemo(
    () =>
      new MeshBasicMaterial({
        // Over white, because tone mapping dims it.
        color: new Color('#fbf3e4').multiplyScalar(3),
        transparent: true,
      }),
    [],
  );
  const shape = useMemo(() => new CircleGeometry(1, 28), []);
  useEffect(
    () => () => {
      ink.dispose();
      shape.dispose();
    },
    [ink, shape],
  );

  useFrame(() => {
    if (!group.current) return;
    const { face, blink } = ignition;
    group.current.visible = face > 0.001;
    if (!group.current.visible) return;
    ink.setValues({ opacity: face });
    group.current.children.forEach((side) =>
      side.children.forEach((part, i) => {
        const [, , rx, ry] = FACE_PARTS[i];
        part.scale.set(rx / 50, (ry / 50) * (i < 2 ? blink : 1), 1);
      }),
    );
  });

  return (
    <group ref={group}>
      {SIDES.map((angle) => (
        <group key={angle} rotation={[0, angle, 0]}>
          {FACE_PARTS.map(([x, y], i) => (
            <mesh
              key={i}
              geometry={shape}
              material={ink}
              position={[(x - 50) / 50, (50 - y) / 50, 1.004]}
              raycast={noRaycast}
            />
          ))}
        </group>
      ))}
    </group>
  );
}
