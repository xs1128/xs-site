import {
  ClampToEdgeWrapping,
  HalfFloatType,
  LinearFilter,
  ShaderMaterial,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import type { WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { FULLSCREEN_VERTEX } from './skyShader';

/** Width of the simulated patch of sea around the cube, in world units. */
export const FIELD_SIZE = 26;
const STEP = 1 / 60;
const MAX_STEPS = 3;
const MAX_DROPS = 6;

/* r: height, g: speed. Height obeys h'' = c²∇²h - s∇⁴h. The first term is a
   plain wave. The second is surface tension: it makes short waves outrun long
   ones, which is why one drop gives a train of fine rings and not one hoop.
   Stable while c² * 8 + s * 64 < 4. */
const FRAGMENT = /* glsl */ `
uniform sampler2D uField;
uniform vec4 uDrops[${MAX_DROPS}];
uniform float uCells;
varying vec2 vUv;

float at(ivec2 cell) {
  return texelFetch(uField, clamp(cell, ivec2(0), ivec2(int(uCells) - 1)), 0).x;
}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 state = texelFetch(uField, c, 0).xy;
  float h = state.x;

  float near = at(c + ivec2(1, 0)) + at(c - ivec2(1, 0)) + at(c + ivec2(0, 1)) + at(c - ivec2(0, 1));
  float diagonal = at(c + ivec2(1, 1)) + at(c - ivec2(1, 1)) + at(c + ivec2(1, -1)) + at(c + ivec2(-1, 1));
  float far = at(c + ivec2(2, 0)) + at(c - ivec2(2, 0)) + at(c + ivec2(0, 2)) + at(c - ivec2(0, 2));
  // Nine points, so the rings stay round on a square grid.
  float bend = (4.0 * near + diagonal - 20.0 * h) / 6.0;
  float tension = 20.0 * h - 8.0 * near + 2.0 * diagonal + far;

  float speed = (state.y + 0.07 * bend - 0.022 * tension) * 0.9885;
  h += speed + 0.006 * bend;

  /* A drop pushes a hollow and raises a rim, so no water is made or lost. */
  vec2 p = (vUv - 0.5) * ${FIELD_SIZE.toFixed(1)};
  for (int i = 0; i < ${MAX_DROPS}; i++) {
    vec4 drop = uDrops[i];
    if (drop.w == 0.0) continue;
    vec2 d = (p - drop.xy) / drop.z;
    float r2 = dot(d, d);
    h -= drop.w * (1.0 - r2) * exp(-r2);
  }

  // The rim of the patch soaks up waves, so nothing bounces back.
  vec2 rim = smoothstep(0.5, 0.4, abs(vUv - 0.5));
  float keep = mix(0.9, 1.0, rim.x * rim.y);
  gl_FragColor = vec4(h * keep, speed * keep, 0.0, 1.0);
}
`;

/* A patch of real, simulated water on top of the swell. Rings spread, cross and
   fade by themselves; callers only add drops. */
export class RippleField {
  readonly texture = { value: null as WebGLRenderTarget['texture'] | null };
  private from: WebGLRenderTarget;
  private to: WebGLRenderTarget;
  private readonly field = {
    value: null as WebGLRenderTarget['texture'] | null,
  };
  private readonly slots = Array.from(
    { length: MAX_DROPS },
    () => new Vector4(),
  );
  private readonly quad: FullScreenQuad;
  private queue: Vector4[] = [];
  private owed = 0;
  private isFresh = true;

  constructor(cells: number) {
    [this.from, this.to] = [0, 1].map(
      () =>
        new WebGLRenderTarget(cells, cells, {
          type: HalfFloatType,
          depthBuffer: false,
          minFilter: LinearFilter,
          magFilter: LinearFilter,
          wrapS: ClampToEdgeWrapping,
          wrapT: ClampToEdgeWrapping,
        }),
    );
    this.texture.value = this.from.texture;
    this.quad = new FullScreenQuad(
      new ShaderMaterial({
        uniforms: {
          uField: this.field,
          uDrops: { value: this.slots },
          uCells: { value: cells },
        },
        vertexShader: FULLSCREEN_VERTEX,
        fragmentShader: FRAGMENT,
        depthTest: false,
        depthWrite: false,
      }),
    );
  }

  drop(x: number, z: number, radius: number, strength: number) {
    const reach = FIELD_SIZE * 0.42;
    if (Math.abs(x) > reach || Math.abs(z) > reach) return;
    if (this.queue.length < MAX_DROPS * 2)
      this.queue.push(new Vector4(x, z, radius, strength));
  }

  advance(delta: number) {
    this.owed = Math.min(this.owed + delta, STEP * MAX_STEPS);
  }

  /** Runs the steps owed since the last frame. Leaves its own render target. */
  simulate(gl: WebGLRenderer) {
    if (this.isFresh) {
      this.isFresh = false;
      for (const target of [this.from, this.to]) {
        gl.setRenderTarget(target);
        gl.clear(true, false, false);
      }
    }
    while (this.owed >= STEP) {
      this.owed -= STEP;
      this.slots.forEach((slot) => {
        const next = this.queue.shift();
        if (next) slot.copy(next);
        else slot.set(0, 0, 1, 0);
      });
      this.field.value = this.from.texture;
      gl.setRenderTarget(this.to);
      this.quad.render(gl);
      [this.from, this.to] = [this.to, this.from];
    }
    this.texture.value = this.from.texture;
  }

  dispose() {
    this.from.dispose();
    this.to.dispose();
    (this.quad.material as ShaderMaterial).dispose();
    this.quad.dispose();
    this.isFresh = true;
  }
}
