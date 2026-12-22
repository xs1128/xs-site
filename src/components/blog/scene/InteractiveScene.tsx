'use client';

import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Mesh,
  InstancedMesh,
  Object3D,
  AdditiveBlending,
  Color,
  Vector3,
} from 'three';
import type { Group } from 'three';
import { OrbitControls } from '@react-three/drei';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors } from '@/styles/blog/colors';
import TerminalCube from './TerminalCube';
import { Atmosphere, type Quality } from './atmosphere';
import CameraLens from './CameraLens';
import Drips from './Drips';
import FrameGovernor from './FrameGovernor';
import { isSoftwareRendered } from './gpu';
import { Ignition } from './ignition';
import IntroDirector from './IntroDirector';
import { startZoom } from './stage';
import SkyAndSea from './SkyAndSea';
import Spray from './Spray';
import StarField from './StarField';
import Constellation from './Constellation';
import { useTerminalStats } from './useTerminalStats';
import { useSunPosition, type SunState } from './useSunPosition';

type Particle = {
  x: number;
  y: number;
  z: number;
  speed: number;
  offset: number;
};

const PARTICLE_COUNT = 50;
const EMBER = new Color(colors.accent).multiplyScalar(3.2);
const SAGITTARIUS_AT = new Vector3(-376, 274, -651);

// Decorative scatter, generated once at module load, so Math.random never
// runs during render (pure render) and there's no setState-in-effect.
const PARTICLES: Particle[] = Array.from({ length: PARTICLE_COUNT }, () => ({
  x: (Math.random() - 0.5) * 15,
  y: (Math.random() - 0.5) * 15,
  z: (Math.random() - 0.5) * 10 - 5,
  speed: Math.random() * 0.5 + 0.5,
  offset: Math.random() * Math.PI * 2,
}));

function BackgroundParticles({
  glowing,
  ignition,
}: {
  glowing: boolean;
  ignition: Ignition;
}) {
  const particlesRef = useRef<InstancedMesh>(null);
  const dummy = useRef<Object3D>(new Object3D());

  useFrame((state) => {
    if (!particlesRef.current || !dummy.current) return;

    const time = state.clock.getElapsedTime();
    const { embers } = ignition;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const particle = PARTICLES[i];

      // Floating animation
      const floatY = Math.sin(time * particle.speed + particle.offset) * 0.3;
      const floatX = Math.cos(time * 0.5 + particle.offset) * 0.2;

      dummy.current.position.set(
        particle.x + floatX,
        particle.y + floatY,
        particle.z,
      );
      // The intro throws them out of the cube.
      dummy.current.position.multiplyScalar(embers);
      dummy.current.rotation.set(time * 0.1 + i * 0.1, time * 0.2 + i * 0.1, 0);
      dummy.current.scale.setScalar(0.1 * embers);
      dummy.current.updateMatrix();

      particlesRef.current.setMatrixAt(i, dummy.current.matrix);
    }

    particlesRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={particlesRef}
      args={[undefined, undefined, PARTICLE_COUNT]}
    >
      <octahedronGeometry args={[0.1, 0]} />
      {glowing ? (
        <meshBasicMaterial
          color={EMBER}
          transparent
          opacity={0.5}
          depthWrite={false}
          blending={AdditiveBlending}
        />
      ) : (
        <meshLambertMaterial color={colors.accent} transparent opacity={0.3} />
      )}
    </instancedMesh>
  );
}

function PlainEnvironment() {
  return (
    <>
      <color attach="background" args={[colors.background]} />

      {/* Lighting - room effect with multiple light sources */}
      <ambientLight intensity={0.6} />

      {/* Main directional light from top */}
      <directionalLight position={[0, 15, 5]} intensity={0.8} />

      {/* Fill light from left */}
      <pointLight position={[-10, 5, -10]} intensity={0.4} color="#E8E4D9" />

      {/* Accent light from front-right */}
      <pointLight position={[8, 3, 8]} intensity={0.3} color={colors.accent} />

      {/* Rim light from behind for depth */}
      <spotLight
        position={[0, 10, -15]}
        angle={0.3}
        penumbra={0.5}
        intensity={0.5}
        color="#FFFFFF"
      />

      {/* Soft hemisphere light for ambient fill */}
      <hemisphereLight args={['#FFFFFF', '#D4CFC5', 0.4]} />
    </>
  );
}

function ReadySignal({ onReady }: { onReady?: () => void }) {
  const frames = useRef(0);
  const fired = useRef(false);

  useFrame(() => {
    if (fired.current) return;
    frames.current += 1;
    if (frames.current < 2) return;
    fired.current = true;
    onReady?.();
  });

  return null;
}

function MythicEnvironment({
  sun,
  cubeRef,
  ignition,
  isMobile,
  isStill,
  onPixelRatio,
}: {
  ignition: Ignition;
  sun: SunState;
  cubeRef: RefObject<Mesh | null>;
  isMobile: boolean;
  isStill: boolean;
  onPixelRatio: (ratio: number) => void;
}) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const quality = useMemo<Quality>(() => {
    if (isSoftwareRendered(gl.getContext())) return 'minimal';
    return isMobile ? 'light' : 'high';
  }, [gl, isMobile]);
  const isMinimal = quality === 'minimal';
  const atmosphere = useMemo(
    () => new Atmosphere(quality, ignition),
    [quality, ignition],
  );
  useEffect(() => () => atmosphere.dispose(), [atmosphere]);
  useEffect(() => {
    atmosphere.setSun(sun);
    if (!isStill) return;
    // Nothing else would draw the new hour.
    atmosphere.repaint();
    invalidate();
  }, [atmosphere, sun, isStill, invalidate]);
  useEffect(() => {
    if (isMinimal) onPixelRatio(0.5);
  }, [isMinimal, onPixelRatio]);

  // Starlight does not reach under water.
  const starsRef = useRef<Group>(null);
  const zodiacRef = useRef<Group>(null);
  useFrame(() => {
    if (zodiacRef.current)
      zodiacRef.current.visible = ignition.uniform.value.y > 0.9;
    if (starsRef.current)
      starsRef.current.visible = atmosphere.submerged.value < 0.5;
  });

  const { night, daylight } = sun;
  const light = useMemo(
    () => ({
      ambient: new Color('#FFFFFF').lerp(new Color('#8FA8D8'), night),
      above: new Color('#BBDCF2').lerp(new Color('#4C6294'), night),
      below: new Color('#4E7E96').lerp(new Color('#101B2E'), night),
      key: new Color('#FFF6E0').lerp(new Color('#CBD8F5'), night),
    }),
    [night],
  );

  return (
    <>
      <SkyAndSea
        atmosphere={atmosphere}
        cubeRef={cubeRef}
        isLight={quality !== 'high'}
        isStill={isStill}
      />
      <Spray atmosphere={atmosphere} />
      {!isStill && <Drips atmosphere={atmosphere} cubeRef={cubeRef} />}
      {night > 0.02 && (
        <group ref={starsRef}>
          <StarField atmosphere={atmosphere} opacity={night} />
          <group ref={zodiacRef}>
            <Constellation
              position={SAGITTARIUS_AT}
              opacity={night}
              occluders={[cubeRef]}
            />
          </group>
        </group>
      )}

      <ambientLight
        intensity={0.25 + daylight * 0.45 + night * 0.07}
        color={light.ambient}
      />
      <hemisphereLight
        args={[light.above, light.below, 0.5 + daylight * 0.6 + night * 0.2]}
      />
      <directionalLight
        position={night > 0.5 ? sun.moonPosition : sun.sunPosition}
        intensity={0.3 + daylight * 0.9 + night * 0.65}
        color={light.key}
      />

      {!isMinimal && <CameraLens atmosphere={atmosphere} />}
    </>
  );
}

interface InteractiveSceneProps {
  isMobile?: boolean;
  rich?: boolean;
  /** True once the skeleton starts to leave: the intro may run. */
  isLive?: boolean;
  onReady?: () => void;
  /** Asks for fewer pixels when the computer is slow. */
  onPixelRatio: (ratio: number) => void;
}

export default function InteractiveScene({
  isMobile = false,
  rich = true,
  isLive = true,
  onReady,
  onPixelRatio,
}: InteractiveSceneProps) {
  const stats = useTerminalStats();
  const cubeRef = useRef<Mesh>(null);
  const sun = useSunPosition();
  const isStill = useReducedMotion();
  const ignition = useMemo(() => new Ignition(), []);

  return (
    <>
      <IntroDirector
        ignition={ignition}
        isLive={isLive}
        isStill={isStill}
        zoom={startZoom(isMobile, rich)}
      />

      {rich ? (
        <MythicEnvironment
          ignition={ignition}
          sun={sun}
          cubeRef={cubeRef}
          isMobile={isMobile}
          isStill={isStill}
          onPixelRatio={onPixelRatio}
        />
      ) : (
        <PlainEnvironment />
      )}

      {/* Background floating particles */}
      <BackgroundParticles glowing={rich} ignition={ignition} />

      <FrameGovernor
        ignition={ignition}
        isStill={isStill}
        onPixelRatio={onPixelRatio}
      />

      <ReadySignal onReady={onReady} />

      {/* Terminal Cube - displays blog stats */}
      <TerminalCube
        stats={stats}
        ignition={ignition}
        meshRef={cubeRef}
        isStill={isStill}
      />

      {/* Camera controls for user interaction */}
      <OrbitControls
        makeDefault
        enableZoom={true}
        enablePan={false}
        autoRotate={false}
        minDistance={3}
        maxDistance={10}
      />
    </>
  );
}
