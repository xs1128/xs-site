/* Sky GLSL. Colours are linear HDR; the bloom pass tone maps them. */
import { PAPER_GLSL } from './paperShader';
import { PLANET_RADIUS } from './stage';

export const SKY_COMMON = /* glsl */ `
uniform float uTime;
uniform sampler2D uNoise;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uPlanetDir;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uSunTint;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uGlow;
uniform float uNight;
uniform float uCover;

#define PLANET_RADIUS ${PLANET_RADIUS}
#define MOON_RADIUS 0.082

float noise3(vec3 x) {
  vec3 p = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 uv = p.xy + vec2(37.0, 17.0) * p.z + f.xy;
  vec2 slices = textureLod(uNoise, (uv + 0.5) / 256.0, 0.0).xy;
  return mix(slices.x, slices.y, f.z);
}

float fbm3(vec3 p) {
  float sum = 0.5 * noise3(p);
  p = p * 2.03 + 11.3;
  sum += 0.25 * noise3(p);
  p = p * 2.01 + 7.1;
  sum += 0.125 * noise3(p);
  p = p * 2.02 + 3.7;
  sum += 0.0625 * noise3(p);
  return sum / 0.9375;
}

vec3 baseSky(vec3 rd) {
  float h = max(rd.y, 0.0);
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
  col = mix(col, uZenith, smoothstep(0.1, 0.72, h));

  float s = max(dot(rd, uSunDir), 0.0);
  // A high sun keeps its glow tight, so the blue survives.
  float spread = 1.0 - 0.65 * smoothstep(0.04, 0.26, uSunDir.y);
  col += uSunTint * uGlow * (0.1 * spread * pow(s, 5.0) + 0.2 * pow(s, 40.0) + 0.7 * pow(s, 500.0));
  col += uSunTint * uGlow * 0.4 * spread * exp(-h * 10.0) * pow(s, 4.0);

  float m = max(dot(rd, uMoonDir), 0.0);
  col += vec3(0.3, 0.52, 1.0) * uNight * (0.05 * pow(m, 10.0) + 0.16 * pow(m, 90.0));
  return col;
}

/* Local coordinates on a disc in the sky, 1.0 at its edge. */
vec3 discSpace(vec3 rd, vec3 dir, float radius) {
  vec3 u = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
  vec3 v = cross(u, dir);
  return vec3(dot(rd, u) / radius, dot(rd, v) / radius, dot(rd, dir));
}
`;

const SOFT_BODY = /* glsl */ `
vec3 sunRays(vec3 rd) {
  vec3 q = discSpace(rd, uSunDir, 1.0);
  if (q.z < 0.0) return vec3(0.0);
  float r = length(q.xy);
  vec2 a = q.xy / max(r, 1e-4);
  float n = noise3(vec3(a * 4.0, uTime * 0.06));
  n *= noise3(vec3(a * 11.0, 9.0 - uTime * 0.09));
  return uSunTint * uGlow * n * exp(-r * 2.6) * smoothstep(0.02, 0.2, r) * 0.9;
}

float curtain(vec2 p) {
  vec2 warp = vec2(
    noise3(vec3(p * 0.45, uTime * 0.045)),
    noise3(vec3(p * 0.45 + 31.0, uTime * 0.045))
  ) - 0.5;
  p += warp * 2.6;
  float ridge = 1.0 - abs(2.0 * noise3(vec3(p * 0.5, 4.0 + uTime * 0.02)) - 1.0);
  float streak = 0.35 + 0.65 * noise3(vec3(p * 7.0, uTime * 0.35));
  return pow(ridge, 15.0) * streak;
}

vec3 aurora(vec3 rd, float jitter) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < AURORA_STEPS; i++) {
    float k = (float(i) + jitter) / float(AURORA_STEPS);
    float altitude = 1.0 + 1.5 * k * k;
    vec2 p = rd.xz * altitude / (rd.y + 0.12);
    vec3 tint = mix(vec3(0.08, 1.0, 0.5), vec3(0.1, 0.65, 1.0), smoothstep(0.05, 0.4, k));
    tint = mix(tint, vec3(0.75, 0.16, 1.0), smoothstep(0.3, 0.85, k));
    sum += tint * curtain(p) * exp(-k * 2.6) * smoothstep(0.0, 0.06, k);
  }
  return sum / float(AURORA_STEPS) * 7.0 * smoothstep(0.03, 0.2, rd.y);
}

vec3 milkyWay(vec3 rd) {
  const vec3 axis = vec3(0.6428, 0.5834, 0.4967);
  float across = dot(rd, axis);
  float warp = fbm3(rd * 3.1) - 0.5;
  float offBand = (across + warp * 0.28) * 4.2;
  float band = exp(-offBand * offBand);
  float gas = fbm3(rd * 5.0 + 4.0);
  float dust = smoothstep(0.42, 0.72, fbm3(rd * 9.0 + 20.0));
  vec3 col = mix(vec3(0.1, 0.16, 0.55), vec3(0.62, 0.16, 0.5), smoothstep(0.35, 0.65, gas));
  col = mix(col, vec3(1.0, 0.72, 0.52), pow(band, 6.0) * 0.55);
  return col * band * (0.25 + gas) * (1.0 - 0.75 * dust * band) * 0.5;
}

#define CLOUD_LOW 1.0
#define CLOUD_HIGH 2.5

float cloudDensity(vec3 p) {
  float h = (p.y - CLOUD_LOW) / (CLOUD_HIGH - CLOUD_LOW);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = p + vec3(uTime * 0.018, 0.0, uTime * 0.01);
  float tower = noise3(vec3(q.xz * 0.42, 2.0));
  float top = tower * 1.25;
  float shape = smoothstep(0.0, 0.1, h) * (1.0 - smoothstep(top - 0.1, top + 0.2, h));
  // Most samples are clear air: leave before the costly noise.
  if (shape < 0.01 || tower * 0.55 + 0.66 < uCover) return 0.0;
  float body = fbm3(q * vec3(1.9, 2.1, 1.9));
  return clamp((body * 0.75 + tower * 0.55 - uCover) * 5.5, 0.0, 1.0) * shape;
}

/* rgb: light scattered to the eye, a: how much sky still shows. */
vec4 clouds(vec3 rd, float jitter, vec3 haze) {
  if (rd.y < 0.012) return vec4(0.0, 0.0, 0.0, 1.0);
  float near = CLOUD_LOW / rd.y;
  float far = min(CLOUD_HIGH / rd.y, near + 13.0);
  float stride = (far - near) / float(CLOUD_STEPS);
  float through = 1.0;
  vec3 light = vec3(0.0);
  vec3 key = uNight > 0.5 ? uMoonDir : uSunDir;
  key = normalize(vec3(key.x, max(key.y, 0.16), key.z));
  float forward = pow(max(dot(rd, key), 0.0), 10.0);

  for (int i = 0; i < CLOUD_STEPS; i++) {
    float t = near + stride * (float(i) + jitter);
    vec3 p = rd * t;
    float d = cloudDensity(p);
    if (d > 0.01) {
      float toward = cloudDensity(p + key * 0.28);
      float lit = clamp(0.62 + (d - toward) * 1.3, 0.0, 1.0);
      float height = clamp((p.y - CLOUD_LOW) / 1.2, 0.0, 1.0);
      vec3 col = mix(uCloudShade, uCloudLit, lit * (0.35 + 0.65 * height));
      col += uCloudLit * forward * (1.0 - d) * 0.9;
      col = mix(haze, col, exp(-t * 0.045));
      float a = 1.0 - exp(-d * stride * 3.4);
      light += col * a * through;
      through *= 1.0 - a;
      if (through < 0.02) break;
    }
  }
  float fade = smoothstep(0.012, 0.07, rd.y);
  return vec4(light * fade, mix(1.0, through, fade));
}

vec4 softSky(vec3 rd, float jitter) {
  vec3 col = baseSky(rd);
  vec4 cloud = clouds(rd, jitter, col);
  if (cloud.a > 0.02) {
    if (uNight > 0.01) col += (milkyWay(rd) + aurora(rd, jitter)) * uNight;
    if (uGlow > 0.01) col += sunRays(rd);
  }
  return vec4(col * cloud.a + cloud.rgb, cloud.a * smoothstep(-0.005, 0.05, rd.y));
}
`;

const BODIES = /* glsl */ `
/* Cloud swallows the disc, but its glow still comes through. */
vec3 sunDisc(vec3 rd, float clear) {
  float r = acos(clamp(dot(rd, uSunDir), -1.0, 1.0));
  float disc = smoothstep(0.034, 0.03, r) * 14.0 * clear * clear;
  float veil = exp(-r * 22.0) * 0.9 * (1.0 - 0.6 * clear);
  return uSunTint * uGlow * (disc + veil) * smoothstep(-0.03, 0.0, rd.y);
}

vec3 moonDisc(vec3 rd) {
  vec3 q = discSpace(rd, uMoonDir, MOON_RADIUS);
  float r2 = dot(q.xy, q.xy);
  if (q.z < 0.0 || r2 > 1.0) return vec3(0.0);
  vec3 n = vec3(q.xy, sqrt(1.0 - r2));
  float seas = smoothstep(0.42, 0.66, fbm3(n * 2.1 + 5.0));
  float craters = fbm3(n * 9.0);
  float lit = smoothstep(-0.15, 0.75, dot(n, normalize(vec3(-0.55, 0.35, 0.75))));
  vec3 col = mix(vec3(1.0, 0.97, 0.9), vec3(0.42, 0.55, 0.8), seas * 0.75);
  col *= 0.6 + 0.65 * craters;
  float edge = smoothstep(1.0, 0.94, r2);
  return col * (0.06 + 1.9 * lit) * edge * uNight;
}

/* a: how much sky the planet covers. By day it is a pale ghost. */
vec4 planet(vec3 rd) {
  vec3 q = discSpace(rd, uPlanetDir, PLANET_RADIUS);
  if (q.z < 0.0 || dot(q.xy, q.xy) > 7.0) return vec4(0.0);
  const float c = 0.9135;
  const float s = 0.4067;
  vec2 p = vec2(c * q.x + s * q.y, -s * q.x + c * q.y);
  vec3 col = vec3(0.0);
  float cover = 0.0;
  float r2 = dot(p, p);
  vec3 sunLocal = normalize(vec3(-0.75, 0.25, 0.5));

  if (r2 < 1.0) {
    vec3 n = vec3(p, sqrt(1.0 - r2));
    float bend = fbm3(n * vec3(2.0, 5.0, 2.0)) - 0.5;
    float bands = noise3(vec3(n.y * 9.0 + bend * 2.2, 3.0, 1.0));
    vec3 body = mix(vec3(0.95, 0.5, 0.42), vec3(0.42, 0.4, 0.95), bands);
    body = mix(body, vec3(1.0, 0.86, 0.68), smoothstep(0.6, 0.9, bands));
    float lit = smoothstep(-0.1, 0.9, dot(n, sunLocal));
    float rim = pow(1.0 - n.z, 3.0) * smoothstep(-0.3, 0.5, dot(n, sunLocal));
    float shadow = 1.0 - 0.55 * smoothstep(0.12, 0.0, abs(p.y + 0.24 * n.z - 0.02));
    col = (body * lit * shadow + vec3(0.5, 0.7, 1.0) * rim * 0.9) * smoothstep(1.0, 0.97, r2);
    cover = smoothstep(1.0, 0.97, r2);
  }

  float ring = length(vec2(p.x, p.y / 0.24));
  if (ring > 1.3 && ring < 2.35 && (r2 > 1.0 || p.y < 0.0)) {
    float grooves = 0.35 + 0.65 * noise3(vec3(ring * 26.0, 1.0, 8.0));
    float gap = 1.0 - smoothstep(0.05, 0.02, abs(ring - 1.86));
    float edge = smoothstep(1.3, 1.4, ring) * smoothstep(2.35, 2.2, ring);
    float band = grooves * gap * edge * 0.8;
    col = mix(col, vec3(1.0, 0.82, 0.66) * 0.75, band);
    cover = max(cover, band);
  }
  float haze = smoothstep(0.0, 0.16, rd.y);
  return vec4(col * mix(0.42, 0.5, uNight), cover * mix(0.2, 0.9, uNight)) * haze;
}
`;

const METEOR = /* glsl */ `
vec3 meteor(vec3 rd) {
  float slot = floor(uTime / 6.5);
  float t = fract(uTime / 6.5) * 6.5;
  if (t > 1.1) return vec3(0.0);
  float a = fract(sin(slot * 12.9898) * 43758.5453);
  float b = fract(sin(slot * 78.233) * 24634.6345);
  vec3 from = normalize(vec3(mix(-0.75, 0.75, a), mix(0.34, 0.62, b), -1.0));
  vec3 q = discSpace(rd, from, 1.0);
  if (q.z < 0.0) return vec3(0.0);
  vec2 dir = normalize(vec2(a > 0.5 ? -1.0 : 1.0, -0.42));
  float along = dot(q.xy, dir);
  float across = dot(q.xy, vec2(-dir.y, dir.x));
  float head = t * 0.62;
  float tail = smoothstep(head - 0.24, head, along) * step(along, head);
  float line = exp(-across * across * 810000.0) + 0.25 * exp(-across * across * 67600.0);
  return vec3(0.75, 0.92, 1.0) * tail * line * 5.0 * sin(clamp(t / 1.1, 0.0, 1.0) * 3.14159);
}
`;

/* Panorama of the upper half of the sky: clouds, aurora, haze, and in alpha how
   much of the stars behind them shows. It is costly but slow to change, so it
   is painted a strip at a time and blended between two finished copies. v is
   sqrt(height), which gives the horizon the most texels. */
export const PANORAMA_FRAGMENT = /* glsl */ `
${SKY_COMMON}
${SOFT_BODY}
varying vec2 vUv;

void main() {
  float y = vUv.y * vUv.y;
  float a = (vUv.x - 0.5) * 6.2831853;
  float across = sqrt(max(1.0 - y * y, 0.0));
  vec3 rd = vec3(sin(a) * across, y, -cos(a) * across);
  float jitter = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))) + uTime);
  gl_FragColor = max(softSky(rd, jitter), 0.0);
}
`;

export const PANORAMA_LOOKUP = /* glsl */ `
uniform sampler2D uSkyFrom;
uniform sampler2D uSkyTo;
uniform float uSkyBlend;

vec4 panorama(vec3 rd, float blur) {
  vec2 uv = vec2(atan(rd.x, -rd.z) / 6.2831853 + 0.5, sqrt(clamp(rd.y, 0.0, 1.0)));
  return mix(textureLod(uSkyFrom, uv, blur), textureLod(uSkyTo, uv, blur), uSkyBlend);
}
`;

export const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const DOME_VERTEX = /* glsl */ `
varying vec3 vRay;
void main() {
  vRay = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`;

export const DOME_FRAGMENT = /* glsl */ `
${SKY_COMMON}
${BODIES}
${METEOR}
${PANORAMA_LOOKUP}
${PAPER_GLSL}
uniform float uSubmerged;
uniform vec3 uIntro;
varying vec3 vRay;

void main() {
  vec3 rd = normalize(vRay);
  vec3 deep = vec3(0.0);
  if (uSubmerged > 0.0) {
    vec2 a = rd.xz / max(length(rd.xz), 1e-3);
    float shafts = noise3(vec3(a * 6.0, uTime * 0.12)) * noise3(vec3(a * 15.0, 5.0 - uTime * 0.17));
    deep = mix(uZenith * vec3(0.1, 0.55, 0.6), uMid * vec3(0.12, 0.75, 0.85) + uZenith * vec3(0.0, 0.5, 0.5), smoothstep(-0.7, 0.9, rd.y));
    deep *= 0.6 + 1.6 * shafts * smoothstep(-0.5, 0.8, rd.y);
  }
  if (uSubmerged >= 1.0) {
    gl_FragColor = vec4(deep, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  /* Intro: paint soaks upward from the horizon. Fresh sky is still in thick,
     swirling strokes, which then settle into the real one. */
  vec3 seen = rd;
  float ahead = -9.0;
  float strokes = 0.0;
  if (uIntro.z < 0.5) {
    float lobes = noise3(rd * 3.2) + 0.4 * noise3(rd * 11.0) + 0.14 * noise3(rd * 34.0) - 0.77;
    ahead = (rd.y - uIntro.y) * 1.6 + lobes * 0.5;
    float fresh = exp(min(ahead, 0.0) * 1.5) * smoothstep(1.6, 1.0, uIntro.y);
    vec3 coarse = vec3(noise3(rd * 5.0), noise3(rd * 5.0 + 17.0), noise3(rd * 5.0 + 41.0)) - 0.5;
    vec3 curl = rd * 13.0 + coarse * 9.0;
    vec3 fine = vec3(noise3(curl), noise3(curl + 23.0), noise3(curl + 57.0)) - 0.5;
    rd = normalize(rd + (coarse * 0.5 + fine * 0.16) * fresh);
    rd.y = max(rd.y, 0.002);
    strokes = (noise3(curl * vec3(1.5, 5.0, 1.5) + fine * 6.0) - 0.5) * 0.9 * fresh;
  }

  // Four taps between texels average out the ray march's dither.
  vec3 side = normalize(vec3(-rd.z, 0.0, rd.x)) * 0.0022;
  vec3 lift = vec3(0.0, 0.0016 * sqrt(max(rd.y, 0.02)) * 2.0, 0.0);
  vec4 soft = 0.25 * (panorama(rd + side + lift, 0.4) + panorama(rd - side + lift, 0.4)
    + panorama(rd + side - lift, 0.4) + panorama(rd - side - lift, 0.4));
  vec4 world = planet(rd);
  vec3 behind = soft.rgb + moonDisc(rd) * soft.a + sunDisc(rd, soft.a);
  vec3 col = behind * (1.0 - world.a * soft.a) + world.rgb * soft.a;
  if (uNight > 0.3) col += meteor(rd) * uNight * soft.a;

  if (uIntro.z < 0.5) {
    col *= 1.0 + strokes;
    col = paint(paperSky(seen), col, ahead);
  }

  gl_FragColor = vec4(mix(col, deep, smoothstep(0.0, 1.0, uSubmerged)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
