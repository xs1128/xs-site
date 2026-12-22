'use client';

import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  HalfFloatType,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Atmosphere } from './atmosphere';
import { lensShader } from './lens';

const STRENGTH = 0.42;
const RADIUS = 0.75;
const THRESHOLD = 1.2;

/* What the camera adds: glow around bright light, and water on the glass. A
   positive frame priority hands rendering to the composer. */
export default function CameraLens({ atmosphere }: { atmosphere: Atmosphere }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);

  const chain = useMemo(() => {
    const target = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      samples: 2,
    });
    const composer = new EffectComposer(gl, target);
    const bloom = new UnrealBloomPass(
      new Vector2(4, 4),
      STRENGTH,
      RADIUS,
      THRESHOLD,
    );
    const water = new ShaderPass(
      new ShaderMaterial(
        lensShader(atmosphere.lens, atmosphere.noise, atmosphere.time),
      ),
    );
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(water);
    composer.addPass(new OutputPass());

    return {
      resize(width: number, height: number, ratio: number) {
        composer.setPixelRatio(ratio);
        composer.setSize(width, height);
        // Glow is soft, so a quarter of the pixels is plenty.
        bloom.setSize((width * ratio) / 2, (height * ratio) / 2);
        water.uniforms.uAspect.value = width / height;
      },
      render(delta: number) {
        // A dry lens costs nothing.
        water.enabled = atmosphere.lens.isWet;
        const { glow } = atmosphere.ignition;
        bloom.enabled = glow > 0;
        bloom.strength = STRENGTH * glow;
        composer.render(delta);
      },
      dispose() {
        composer.passes.forEach((pass) => pass.dispose());
        composer.dispose();
      },
    };
  }, [gl, scene, camera, atmosphere]);

  useEffect(
    () => chain.resize(size.width, size.height, dpr),
    [chain, size, dpr],
  );
  useEffect(() => () => chain.dispose(), [chain]);
  useFrame((_, delta) => chain.render(delta), 1);

  return null;
}
