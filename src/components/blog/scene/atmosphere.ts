import {
  BackSide,
  Color,
  DoubleSide,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Plane,
  Raycaster,
  RepeatWrapping,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { Camera, Object3D, WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { createNoise, createRipples } from './createNoise';
import { Lens } from './lens';
import { OCEAN_FRAGMENT, OCEAN_VERTEX } from './oceanShader';
import type { Ignition } from './ignition';
import { paletteAt } from './palette';
import { RippleField } from './rippleField';
import {
  DOME_FRAGMENT,
  DOME_VERTEX,
  FULLSCREEN_VERTEX,
  PANORAMA_FRAGMENT,
} from './skyShader';
import { PLANET_DIR } from './stage';
import { SEA_LEVEL, swellAt } from './swell';
import type { SunState } from './useSunPosition';

const NIGHT_DEEP = new Color('#020b1c');
const NIGHT_SHALLOW = new Color('#0a5c74');
const DAY_DEEP = new Color('#043a5e');
const DAY_SHALLOW = new Color('#1fb8b4');
const DUSK_DEEP = new Color('#1b1440');
const DUSK_SHALLOW = new Color('#a04a78');
const MOONLIGHT = new Color('#a9c8ff');
const STIR_GAP = 0.22;
const STRIPS = 32;

export type Quality = 'high' | 'light' | 'minimal';

/* Panorama size, ray march steps and ripple grid. Minimal is for browsers with no GPU. */
const QUALITY = {
  high: { size: [2048, 512], aurora: 20, cloud: 16, ripples: 256 },
  light: { size: [1024, 384], aurora: 14, cloud: 11, ripples: 192 },
  minimal: { size: [384, 128], aurora: 7, cloud: 6, ripples: 64 },
} as const;

const uniform = <T>(value: T) => ({ value });

/* Owns every GPU resource behind the sky and the sea. The two share one set of
   uniforms, so the water always mirrors the sky that is on screen. */
export class Atmosphere {
  readonly time = uniform(0);
  readonly night = uniform(0);
  readonly lens = new Lens();
  readonly ripples: RippleField;
  /** x: seconds since the last splash, y: 1 for bubbles, 0 for spray. */
  readonly burst = new Vector2(100, 0);
  readonly foam = uniform(new Color());
  readonly noise = createNoise();
  readonly dome: ShaderMaterial;
  readonly ocean: ShaderMaterial;
  readonly planetDir = uniform(new Vector3(...PLANET_DIR).normalize());
  readonly moonDir = uniform(new Vector3(0, -1, 0));

  readonly panorama;

  // Two finished skies to blend between, and one being painted.
  private readonly skies: WebGLRenderTarget[];
  private oldest: WebGLRenderTarget;
  private newest: WebGLRenderTarget;
  private readonly chop = createRipples();
  private readonly painter: FullScreenQuad;
  private readonly paintTime = uniform(0);
  private readonly sky;
  private readonly sea;
  private readonly eye = new Vector3();
  readonly submerged = uniform(0);
  private readonly raycaster = new Raycaster();
  private readonly surface = new Plane(new Vector3(0, 1, 0), -SEA_LEVEL);
  private readonly touch = new Vector3();
  private readonly lastTouch = new Vector2(1e6, 1e6);
  private strip = -1;

  constructor(
    quality: Quality,
    readonly ignition: Ignition,
  ) {
    const { size, aurora, cloud, ripples } = QUALITY[quality];
    this.ripples = new RippleField(ripples);
    // The cube's start-up shakes the water under it.
    ignition.onWave = () => this.ripples.drop(0, 0, 0.9, 0.5);
    const defines = {
      AURORA_STEPS: aurora,
      CLOUD_STEPS: cloud,
    };

    this.skies = Array.from(
      { length: 3 },
      () =>
        new WebGLRenderTarget(size[0], size[1], {
          type: HalfFloatType,
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: LinearMipmapLinearFilter,
          magFilter: LinearFilter,
          wrapS: RepeatWrapping,
        }),
    );
    [this.oldest, this.newest] = this.skies;
    this.panorama = {
      uSkyFrom: uniform(this.skies[0].texture),
      uSkyTo: uniform(this.skies[1].texture),
      uSkyBlend: uniform(0),
    };

    this.sky = {
      uTime: this.time,
      uNoise: uniform(this.noise),
      uSunDir: uniform(new Vector3(0, 1, 0)),
      uMoonDir: this.moonDir,
      uPlanetDir: this.planetDir,
      uZenith: uniform(new Color()),
      uMid: uniform(new Color()),
      uHorizon: uniform(new Color()),
      uSunTint: uniform(new Color()),
      uCloudLit: uniform(new Color()),
      uCloudShade: uniform(new Color()),
      uGlow: uniform(1),
      uNight: this.night,
      uCover: uniform(0.6),
    };

    this.sea = {
      uRipples: uniform(this.chop),
      uCubeInverse: uniform(new Matrix4()),
      uKeyDir: uniform(new Vector3(0, 1, 0)),
      uKeyColor: uniform(new Color()),
      uDeep: uniform(new Color()),
      uShallow: uniform(new Color()),
      uField: this.ripples.texture,
      uIntro: ignition.uniform,
    };

    this.painter = new FullScreenQuad(
      new ShaderMaterial({
        defines,
        uniforms: { ...this.sky, uTime: this.paintTime },
        vertexShader: FULLSCREEN_VERTEX,
        fragmentShader: PANORAMA_FRAGMENT,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.dome = new ShaderMaterial({
      uniforms: {
        ...this.sky,
        ...this.panorama,
        uSubmerged: this.submerged,
        uIntro: ignition.uniform,
      },
      vertexShader: DOME_VERTEX,
      fragmentShader: DOME_FRAGMENT,
      side: BackSide,
      depthWrite: false,
    });
    this.ocean = new ShaderMaterial({
      uniforms: { ...this.sky, ...this.panorama, ...this.sea },
      vertexShader: OCEAN_VERTEX,
      fragmentShader: OCEAN_FRAGMENT,
      side: DoubleSide,
      transparent: true,
      // One pass: the shader already tells the two faces apart.
      forceSinglePass: true,
    });
  }

  setSun(sun: SunState) {
    this.foam.value
      .set('#e8fbff')
      .lerp(new Color('#7fd8ee'), sun.night)
      .multiplyScalar(1 - 0.35 * sun.night);
    const palette = paletteAt(sun.height);
    const { sky, sea } = this;
    sky.uZenith.value.copy(palette.zenith);
    sky.uMid.value.copy(palette.mid);
    sky.uHorizon.value.copy(palette.horizon);
    sky.uSunTint.value.copy(palette.sunTint);
    sky.uCloudLit.value.copy(palette.cloudLit);
    sky.uCloudShade.value.copy(palette.cloudShade);
    sky.uCover.value = palette.cover;
    sky.uSunDir.value.copy(sun.sunPosition);
    sky.uMoonDir.value.copy(sun.moonPosition);
    sky.uGlow.value = 1 - sun.night;
    sky.uNight.value = sun.night;

    const isMoonlit = sun.night > 0.5;
    sea.uKeyDir.value.copy(isMoonlit ? sun.moonPosition : sun.sunPosition);
    sea.uKeyColor.value
      .copy(isMoonlit ? MOONLIGHT : palette.sunTint)
      .multiplyScalar(
        isMoonlit
          ? (sun.night - 0.5) * 1.6
          : Math.min(1, Math.max(0, (sun.height + 0.06) / 0.1)),
      );

    const day = Math.min(1, Math.max(0, sun.height / 0.45));
    sea.uDeep.value
      .copy(DUSK_DEEP)
      .lerp(DAY_DEEP, day)
      .lerp(NIGHT_DEEP, sun.night);
    sea.uShallow.value
      .copy(DUSK_SHALLOW)
      .lerp(DAY_SHALLOW, day)
      .lerp(NIGHT_SHALLOW, sun.night);
  }

  advance(delta: number) {
    const step = Math.min(delta, 0.1);
    this.time.value += step;
    this.burst.x += step;
    this.lens.advance(step);
    this.ripples.advance(step);
  }

  /* The pose of the paper theatre: first moment, dry lens, no spray. */
  rest() {
    this.time.value = 0;
    this.burst.set(100, 0);
    this.lens.dry();
  }

  /* Paint the whole sky on the next frame instead of a strip at a time. */
  repaint() {
    this.strip = -1;
  }

  /* Drags a finger through the water: a line of small pushes. */
  stir(pointer: Vector2, camera: Camera) {
    this.raycaster.setFromCamera(pointer, camera);
    const hit = this.raycaster.ray.intersectPlane(this.surface, this.touch);
    const { lastTouch } = this;
    if (!hit || hit.distanceTo(camera.position) > 60) {
      lastTouch.set(1e6, 1e6);
      return;
    }
    const moved = Math.hypot(hit.x - lastTouch.x, hit.z - lastTouch.y);
    if (moved < STIR_GAP) return;
    const isFirst = lastTouch.x > 1e5;
    lastTouch.set(hit.x, hit.z);
    if (isFirst) return;
    this.ripples.drop(hit.x, hit.z, 0.3, Math.min(0.1, 0.03 + moved * 0.05));
  }

  private paintStrip(gl: WebGLRenderer, target: WebGLRenderTarget, i: number) {
    const from = Math.floor((i * target.width) / STRIPS);
    const to = Math.floor(((i + 1) * target.width) / STRIPS);
    target.scissorTest = true;
    target.scissor.set(from, 0, to - from, target.height);
    // Mipmaps are built once, with the last strip.
    target.texture.generateMipmaps = i === STRIPS - 1;
    gl.setRenderTarget(target);
    this.painter.render(gl);
  }

  private paintSky(gl: WebGLRenderer) {
    const { panorama } = this;
    if (this.strip < 0) {
      this.paintTime.value = this.time.value;
      for (let i = 0; i < STRIPS; i++) this.paintStrip(gl, this.newest, i);
      this.oldest = this.newest;
      this.strip = 0;
    } else {
      const canvas = this.skies.find(
        (sky) => sky !== this.newest && sky !== this.oldest,
      )!;
      if (this.strip === 0) this.paintTime.value = this.time.value;
      this.paintStrip(gl, canvas, this.strip);
      this.strip += 1;
      if (this.strip === STRIPS) {
        this.oldest = this.newest;
        this.newest = canvas;
        this.strip = 0;
      }
    }
    panorama.uSkyFrom.value = this.oldest.texture;
    panorama.uSkyTo.value = this.newest.texture;
    panorama.uSkyBlend.value = this.strip / STRIPS;
  }

  /* The same swell as the vertex shader, to know when the lens goes under. */
  seaHeightAt(x: number, z: number) {
    let px = x;
    let pz = z;
    let height = 0;
    for (let pass = 0; pass < 2; pass++) {
      const [shiftX, lift, shiftZ] = swellAt(px, pz, this.time.value);
      height = lift;
      px = x - shiftX;
      pz = z - shiftZ;
    }
    return SEA_LEVEL + height;
  }

  private meetSea(isStill: boolean) {
    const depth = this.seaHeightAt(this.eye.x, this.eye.z) - this.eye.y;
    const wasUnder = this.submerged.value === 1;
    // A small dead zone, so a ripple at the glass does not flicker.
    const isUnder = wasUnder ? depth > -0.06 : depth > 0.06;
    if (isUnder === wasUnder) return;
    this.submerged.value = isUnder ? 1 : 0;
    if (isStill) {
      this.lens.state.y = 0;
      return;
    }
    this.lens.splash(isUnder);
    this.burst.set(0, isUnder ? 1 : 0);
    this.ripples.drop(this.eye.x, this.eye.z, 0.8, 0.45);
  }

  render(
    gl: WebGLRenderer,
    camera: Camera,
    cube: Object3D | null,
    isStill: boolean,
  ) {
    camera.updateMatrixWorld();
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.meetSea(isStill);

    if (cube) {
      cube.updateWorldMatrix(true, false);
      this.sea.uCubeInverse.value.copy(cube.matrixWorld).invert();
    }

    const previous = gl.getRenderTarget();
    const { autoClear } = gl;
    gl.autoClear = false;
    this.ripples.simulate(gl);
    // Under water the sky is only a glimpse, so its last copy will do.
    if (!this.submerged.value || this.strip < 0) this.paintSky(gl);
    gl.autoClear = autoClear;
    gl.setRenderTarget(previous);
  }

  dispose() {
    this.skies.forEach((sky) => sky.dispose());
    this.strip = -1;
    this.noise.dispose();
    this.chop.dispose();
    this.ripples.dispose();
    this.dome.dispose();
    this.ocean.dispose();
    (this.painter.material as ShaderMaterial).dispose();
    this.painter.dispose();
  }
}
