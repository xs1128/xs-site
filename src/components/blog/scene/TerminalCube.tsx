'use client';

import { useMemo, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, EdgesGeometry, LineSegments, Mesh } from 'three';
import type { LineBasicMaterial, MeshPhongMaterial } from 'three';
import {
  createFaceTexture,
  disposeTextures,
  type FaceTextConfig,
} from './createFaceTexture';
import CubeFace from './CubeFace';
import type { Ignition } from './ignition';
import { cubeAngle } from './stage';
import type { TerminalStats } from './useTerminalStats';

interface TerminalCubeProps {
  stats: TerminalStats;
  ignition: Ignition;
  meshRef: RefObject<Mesh | null>;
  isStill?: boolean;
}

const noRaycast = () => null;

export default function TerminalCube({
  stats,
  ignition,
  meshRef,
  isStill = false,
}: TerminalCubeProps) {
  const {
    postCount,
    seriesCount,
    pictureCount,
    lastUpdate,
    totalViews,
    isLoading,
  } = stats;

  const textures = useMemo(() => {
    const currentYear = new Date().getFullYear();

    // Face configurations (order: right, left, top, bottom, front, back)
    const faceConfigs: FaceTextConfig[] = [
      // Face 1 (right): POSTS
      {
        mainText: 'POSTS',
        valueText: isLoading ? '...' : postCount.toString(),
      },
      // Face 2 (left): SERIES
      {
        mainText: 'SERIES',
        valueText: isLoading ? '...' : seriesCount.toString(),
      },
      // Face 3 (top): LAST UPDATE
      {
        mainText: 'LAST UPDATE',
        subtext: lastUpdate,
      },
      // Face 4 (bottom): PICTURES
      {
        mainText: 'PICTURES',
        valueText: isLoading ? '...' : pictureCount.toString(),
      },
      // Face 5 (front): VISITS
      {
        mainText: 'VISITS',
        valueText: isLoading
          ? '...'
          : (totalViews?.toLocaleString('en-US') ?? '—'),
      },
      // Face 6 (back): YEAR + VERSION
      {
        mainText: `© ${currentYear}`,
        subtext: 'BLOG v1.0',
      },
    ];

    return faceConfigs.map((config) => createFaceTexture(config));
  }, [postCount, seriesCount, pictureCount, lastUpdate, totalViews, isLoading]);

  useEffect(() => {
    return () => disposeTextures(textures);
  }, [textures]);

  const edges = useMemo(() => new EdgesGeometry(new BoxGeometry(2, 2, 2)), []);
  useEffect(() => () => edges.dispose(), [edges]);
  const wireRef = useRef<LineSegments>(null);

  useFrame(() => {
    const cube = meshRef.current;
    const wire = wireRef.current;
    if (!cube || !wire) return;
    // Read off the clock, so it lines up with the skeleton's cube.
    cube.rotation.y = isStill ? 0 : cubeAngle();

    ignition.light(
      cube.material as unknown as MeshPhongMaterial[],
      wire.material as LineBasicMaterial,
    );
  });

  return (
    <>
      <mesh ref={meshRef} position={[0, 0, 0]}>
        <boxGeometry args={[2, 2, 2]} />
        {textures.map((texture, index) => (
          <meshPhongMaterial
            key={index}
            attach={`material-${index}`}
            map={texture}
            emissive="#FFFFFF"
            emissiveMap={texture}
            emissiveIntensity={0}
            specular="#5A5A5A"
            shininess={45}
          />
        ))}
        <CubeFace ignition={ignition} />
        <lineSegments ref={wireRef} geometry={edges} raycast={noRaycast}>
          <lineBasicMaterial transparent />
        </lineSegments>
      </mesh>
    </>
  );
}
