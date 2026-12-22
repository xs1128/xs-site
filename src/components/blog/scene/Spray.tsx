'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferGeometry,
  Float32BufferAttribute,
  NormalBlending,
  Points,
  Vector3,
} from 'three';
import type { Atmosphere } from './atmosphere';

const COUNT = 220;
const LIFE = 1.9;
const SEEDS = Float32Array.from({ length: COUNT * 4 }, () => Math.random());

const VERTEX = /* glsl */ `
uniform vec2 uBurst;
uniform float uScale;
attribute vec4 aSeed;
varying float vAlpha;
void main() {
  float age = uBurst.x * (0.75 + 0.5 * aSeed.w);
  float angle = aSeed.x * 6.2831853;
  vec2 out_ = vec2(cos(angle), sin(angle));
  vec3 p;
  if (uBurst.y > 0.5) {
    /* Under water: a cloud of bubbles that wobbles up. */
    p.xz = out_ * (0.15 + aSeed.y * 1.1) + 0.05 * sin(age * 7.0 + aSeed.zx * 40.0);
    p.y = -0.9 * aSeed.z + age * (0.35 + 0.6 * aSeed.w);
  } else {
    /* In air: a crown of spray that falls back. */
    float push = 0.4 + aSeed.y * 1.5;
    p.xz = out_ * (0.12 + push * age);
    p.y = (1.6 + 2.4 * aSeed.z) * age - 4.2 * age * age;
  }
  vAlpha = smoothstep(${LIFE.toFixed(1)}, 0.5, age) * smoothstep(0.0, 0.05, age);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = min((0.006 + 0.02 * pow(aSeed.w, 4.0)) * uScale / max(-mv.z, 0.2), 60.0);
  gl_Position = projectionMatrix * mv;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec2 uBurst;
uniform vec3 uLight;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float ball = smoothstep(1.0, 0.75, d);
  float rim = smoothstep(0.45, 0.9, d);
  float alpha = ball * mix(0.55 + 0.35 * (1.0 - d), 0.12 + 0.6 * rim, uBurst.y);
  gl_FragColor = vec4(uLight, alpha * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* Drops thrown up, or bubbles dragged down, when the camera meets the sea. */
export default function Spray({ atmosphere }: { atmosphere: Atmosphere }) {
  const points = useRef<Points>(null);
  const height = useThree((state) => state.size.height * state.viewport.dpr);
  const ahead = useMemo(() => new Vector3(), []);

  const geometry = useMemo(() => {
    const geo = new BufferGeometry();
    geo.setAttribute(
      'position',
      new Float32BufferAttribute(new Float32Array(COUNT * 3), 3),
    );
    geo.setAttribute('aSeed', new Float32BufferAttribute(SEEDS, 4));
    return geo;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uBurst: { value: atmosphere.burst },
      uLight: atmosphere.foam,
      uScale: { value: 1 },
    }),
    [atmosphere],
  );

  useFrame(({ camera }) => {
    const spray = points.current;
    if (!spray) return;
    const age = atmosphere.burst.x;
    spray.visible = age < LIFE;
    if (!spray.visible || age > 0) return;
    // A new burst: place it on the water just in front of the glass.
    camera.getWorldDirection(ahead);
    spray.position.copy(camera.position).addScaledVector(ahead, 1.3);
    spray.position.y = camera.position.y - 0.15;
  });

  return (
    <points
      ref={points}
      geometry={geometry}
      frustumCulled={false}
      visible={false}
      renderOrder={5}
    >
      <shaderMaterial
        uniforms={uniforms}
        uniforms-uScale-value={height}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
        transparent
        depthWrite={false}
        blending={NormalBlending}
      />
    </points>
  );
}
