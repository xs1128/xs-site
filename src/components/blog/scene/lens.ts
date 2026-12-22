import { Vector3, Vector4 } from 'three';
import type { ShaderMaterialParameters, Texture } from 'three';

export const DROP_COUNT = 14;
const SHEET_SECONDS = 1.1;

type Drop = {
  x: number;
  y: number;
  radius: number;
  speed: number;
  pause: number;
  life: number;
};

/* Water on the camera glass. A splash sends a sheet of water down the lens,
   and coming back up leaves a few drops that slide, stick and dry. */
export class Lens {
  readonly drops = Array.from(
    { length: DROP_COUNT },
    () => new Vector4(0, 0, 0, 0),
  );
  /** x: sheet of water, 1 to 0. y: 1 while under water. z: any drops left. */
  readonly state = new Vector3(0, 0, 0);
  private live: Drop[] = [];

  get isWet() {
    return this.state.x > 0 || this.state.y > 0 || this.state.z > 0;
  }

  splash(isUnder: boolean) {
    this.state.x = 1;
    this.state.y = isUnder ? 1 : 0;
    // The sea rinses the lens; only surfacing leaves drops on it.
    this.live = isUnder
      ? []
      : this.drops.map((_, i) => ({
          x: Math.random(),
          y: 0.12 + Math.random() * 0.86,
          radius:
            i < 4 ? 0.04 + Math.random() * 0.025 : 0.01 + Math.random() * 0.018,
          speed: 0,
          pause: 0.5 + Math.random() * 2.5,
          life: 6 + Math.random() * 6,
        }));
  }

  dry() {
    this.live = [];
    this.state.set(0, this.state.y, 0);
  }

  advance(delta: number) {
    this.state.x = Math.max(0, this.state.x - delta / SHEET_SECONDS);

    this.live = this.live.filter((drop) => {
      drop.life -= delta;
      drop.pause -= delta;
      if (drop.pause < 0) {
        // Heavy drops run; light ones creep. Each slide ends in a new stop.
        drop.speed += delta * drop.radius * 9;
        if (drop.pause < -0.7) {
          drop.pause = 0.3 + Math.random() * 1.6;
          drop.speed = 0;
        }
      }
      drop.y -= drop.speed * delta;
      drop.radius *= 1 - delta * 0.05;
      return drop.life > 0 && drop.y > -0.1;
    });

    this.drops.forEach((slot, i) => {
      const drop = this.live[i];
      if (!drop) {
        slot.set(0, 0, 0, 0);
        return;
      }
      const shrink = Math.min(1, drop.life / 1.2);
      slot.set(
        drop.x,
        drop.y,
        drop.radius * shrink,
        1 + Math.min(0.8, drop.speed * 2.5),
      );
    });
    this.state.z = this.live.length ? 1 : 0;
  }
}

export function lensShader(
  lens: Lens,
  noise: Texture,
  time: { value: number },
): ShaderMaterialParameters {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uNoise: { value: noise },
      uTime: time,
      uDrops: { value: lens.drops },
      uState: { value: lens.state },
      uAspect: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform sampler2D uNoise;
      uniform float uTime;
      uniform float uAspect;
      uniform vec4 uDrops[${DROP_COUNT}];
      uniform vec3 uState;
      varying vec2 vUv;

      float smoothNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return texture2D(uNoise, (i + f + 0.5) / 256.0).x;
      }

      void main() {
        vec2 uv = vUv;
        float shine = 0.0;
        float shade = 1.0;

        /* Under water the whole picture sways. */
        uv += uState.y * 0.0045 * vec2(sin(uv.y * 17.0 + uTime * 1.9), cos(uv.x * 14.0 + uTime * 1.6));

        /* The sheet: water running down the glass, thinning from the top. */
        float sheet = uState.x * uState.x;
        if (sheet > 0.0) {
          vec2 flow = vec2(vUv.x * uAspect * 7.0, vUv.y * 2.6 + (1.0 - uState.x) * 4.5);
          float a = smoothNoise(flow);
          float b = smoothNoise(flow * 2.7 + 19.0);
          float cover = smoothstep(vUv.y - 0.15, vUv.y + 0.35, uState.x * 1.25);
          uv += (vec2(a, b) - 0.5) * 0.12 * sheet * cover;
          // Foam: three turned layers, so no grid shows.
          vec2 q = vec2(vUv.x * uAspect, vUv.y) * 13.0 + vec2(a, b) * 1.2 + vec2(0.0, uTime * 2.4);
          mat2 turn = mat2(1.6, 1.2, -1.2, 1.6);
          float froth = 0.5 * smoothNoise(q);
          q = turn * q;
          froth += 0.27 * smoothNoise(q);
          q = turn * q;
          froth += 0.15 * smoothNoise(q);
          q = turn * q;
          froth += 0.08 * smoothNoise(q);
          shine += cover * sheet * (0.4 * smoothstep(0.5, 0.86, froth) + 0.03);
        }

        if (uState.z > 0.0) {
          for (int i = 0; i < ${DROP_COUNT}; i++) {
            vec4 drop = uDrops[i];
            if (drop.z <= 0.0) continue;
            vec2 d = (vUv - drop.xy) * vec2(uAspect, 1.0);
            // Moving drops stretch into a tail above themselves.
            d.y /= d.y > 0.0 ? drop.w * 1.12 : 1.0;
            float bend = atan(d.y, d.x);
            float r = length(d) / (drop.z * (1.0 + 0.07 * sin(bend * 3.0 + float(i) * 2.1)));
            if (r > 1.0) continue;
            float edge = smoothstep(1.0, 0.82, r);
            vec2 n = d / drop.z;
            /* A drop is a tiny lens: it shows the scene upside down. */
            vec2 inside = drop.xy - n * vec2(0.16 / uAspect, 0.16) * (0.6 + 0.4 * r * r);
            uv = mix(uv, clamp(inside, 0.002, 0.998), edge);
            shade *= mix(1.0, 0.55, smoothstep(0.55, 1.0, r) * edge * (0.5 - 0.5 * n.y));
            shine += edge * 0.85 * smoothstep(0.24, 0.05, length(n - vec2(-0.34, 0.42)));
            shine += edge * 0.12 * smoothstep(0.6, 0.95, r) * max(-n.y, 0.0);
          }
        }

        vec4 color = texture2D(tDiffuse, clamp(uv, 0.0, 1.0));
        gl_FragColor = vec4(color.rgb * shade + vec3(0.8, 0.95, 1.0) * shine, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  };
}
