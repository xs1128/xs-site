import { PAPER_GLSL } from './paperShader';
import { FIELD_SIZE } from './rippleField';
import { PANORAMA_LOOKUP, SKY_COMMON } from './skyShader';
import { SWELL, SWELL_PUSH, swellSpeed } from './swell';

const swellLines = SWELL.map(([x, z, wavelength, height]) => {
  const k = (2 * Math.PI) / wavelength;
  const speed = swellSpeed(k);
  return `wave(p, vec2(${x.toFixed(4)}, ${z.toFixed(4)}), ${k.toFixed(5)}, ${height.toFixed(4)}, ${speed.toFixed(5)}, offset, slope, fold);`;
}).join('\n  ');

export const OCEAN_VERTEX = /* glsl */ `
uniform float uTime;
uniform vec3 uIntro;
varying vec3 vWorld;
varying vec2 vRest;
varying vec2 vSlope;
varying float vFold;
varying float vHeight;

void wave(vec2 p, vec2 dir, float k, float amp, float speed,
          inout vec3 offset, inout vec2 slope, inout float fold) {
  float phase = k * dot(dir, p) + uTime * speed;
  float c = cos(phase);
  float s = sin(phase);
  offset.xz += dir * amp * ${SWELL_PUSH.toFixed(2)} * c;
  offset.y += amp * s;
  slope += dir * k * amp * c;
  fold += ${SWELL_PUSH.toFixed(2)} * k * amp * s;
}

void main() {
  vec2 p = position.xz;
  vec3 offset = vec3(0.0);
  vec2 slope = vec2(0.0);
  float fold = 0.0;
  ${swellLines}
  // The intro's front lifts the water as it passes.
  if (uIntro.z < 0.5) {
    float away = length(p);
    float lift = (away - uIntro.x) / (0.5 + 0.16 * away);
    offset.y += 0.3 * exp(-lift * lift) * smoothstep(0.0, 1.5, uIntro.x);
  }
  float calm = 1.0 - 0.94 * smoothstep(50.0, 420.0, length(p));
  vec4 world = modelMatrix * vec4(position + offset * calm, 1.0);
  vWorld = world.xyz;
  vRest = p;
  vSlope = slope * calm / max(1.0 - fold * calm, 0.3);
  vFold = fold * calm;
  vHeight = offset.y * calm;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const OCEAN_FRAGMENT = /* glsl */ `
${SKY_COMMON}
${PANORAMA_LOOKUP}
${PAPER_GLSL}
uniform sampler2D uRipples;
uniform mat4 uCubeInverse;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform sampler2D uField;
uniform vec3 uIntro;
#define FIELD_SIZE ${FIELD_SIZE.toFixed(1)}
varying vec3 vWorld;
varying vec2 vRest;
varying vec2 vSlope;
varying float vFold;
varying float vHeight;

vec3 skyAt(vec3 rd, float blur) {
  return panorama(rd, blur).rgb;
}

vec3 rippleAt(vec2 uv) {
  return texture2D(uRipples, uv).xyz * 2.0 - 1.0;
}

/* Round points of light, at most one per cell, each blinking on its own. */
float plankton(vec2 p, float share) {
  vec2 cell = floor(p);
  vec2 seat = texelFetch(uNoise, ivec2(cell) & 255, 0).xy;
  vec2 luck = texelFetch(uNoise, (ivec2(cell) + ivec2(91, 53)) & 255, 0).xy;
  float d = length(fract(p) - 0.2 - 0.6 * seat);
  float blink = 0.55 + 0.45 * sin(uTime * (0.8 + 1.8 * luck.y) + luck.y * 40.0);
  float glow = exp(-d * d * 90.0) + 0.16 * exp(-d * d * 18.0) * smoothstep(0.5, 0.2, d);
  return glow * blink * step(luck.x, share);
}

/* The cube is one known box, so its mirror image is a single ray test. */
vec4 cubeMirror(vec3 origin, vec3 dir) {
  vec3 o = (uCubeInverse * vec4(origin, 1.0)).xyz;
  vec3 d = mat3(uCubeInverse) * dir;
  vec3 inv = 1.0 / (d + 1e-5);
  vec3 a = (-1.0 - o) * inv;
  vec3 b = (1.0 - o) * inv;
  vec3 lo = min(a, b);
  vec3 hi = max(a, b);
  float near = max(max(lo.x, lo.y), lo.z);
  float far = min(min(hi.x, hi.y), hi.z);
  if (near > far || far < 0.0) return vec4(0.0);
  vec3 hit = o + d * near;
  vec2 face = near == lo.x ? hit.zy : near == lo.y ? hit.xz : hit.xy;
  float text = exp(-dot(face * vec2(1.6, 1.1), face * vec2(1.6, 1.1)) * 1.4);
  return vec4(vec3(0.02, 0.62, 0.05) * text + vec3(0.004, 0.012, 0.01), 1.0);
}

void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 view = toEye / dist;
  vec2 p = vWorld.xz;

  vec3 r1 = rippleAt(p / 17.0 + uTime * vec2(0.012, 0.009));
  vec3 r2 = rippleAt(p.yx / 6.3 + uTime * vec2(-0.021, 0.017));
  vec3 r3 = rippleAt(p / 2.3 + uTime * vec2(0.034, -0.041));
  float nearness = exp(-dist * 0.03);
  vec2 detail = r1.xy * 0.24 + r2.xy * 0.22 * mix(0.45, 1.0, nearness) + r3.xy * 0.13 * nearness;
  detail /= 1.0 + dist * 0.022;

  /* Intro: how far the paint still has to go, in lobes like a stain. The water
     churns where it has just arrived. */
  float ahead = -9.0;
  if (uIntro.z < 0.5) {
    float away = length(p);
    vec2 aim2 = p / max(away, 1e-3);
    float ripe = log(away + 1.0);
    float lobes = noise3(vec3(aim2 * 2.6, ripe * 2.0)) + 0.4 * noise3(vec3(aim2 * 8.0, ripe * 5.0)) + 0.14 * noise3(vec3(aim2 * 26.0, ripe * 15.0)) - 0.77;
    ahead = (away - uIntro.x) / (0.4 + 0.24 * away) + lobes * 1.5;
    detail *= 1.0 + 2.2 * exp(-abs(ahead) * 1.6);
  }

  /* Simulated ripples: their slope bends the reflections like any wave, and
     stirred, for the plankton, is how fast the surface moves there. */
  float stirred = 0.0;
  float relief = 0.0;
  vec2 patch_ = p / FIELD_SIZE + 0.5;
  if (all(greaterThan(patch_, vec2(0.0))) && all(lessThan(patch_, vec2(1.0)))) {
    float e = 1.0 / float(textureSize(uField, 0).x);
    vec2 here = textureLod(uField, patch_, 0.0).xy;
    vec2 slope = vec2(
      textureLod(uField, patch_ + vec2(e, 0.0), 0.0).x - textureLod(uField, patch_ - vec2(e, 0.0), 0.0).x,
      textureLod(uField, patch_ + vec2(0.0, e), 0.0).x - textureLod(uField, patch_ - vec2(0.0, e), 0.0).x
    ) / (2.0 * e * FIELD_SIZE);
    detail += slope;
    // Looking down there is little to reflect. There a ripple shows as light
    // through its near side and shade on the far one.
    relief = clamp(dot(slope, normalize(uKeyDir.xz + vec2(0.35, 0.2))) * 2.4, -0.55, 1.3);
    stirred = smoothstep(0.03, 0.42, length(slope) + abs(here.y) * 9.0);
  }

  vec3 normal = normalize(vec3(-(vSlope.x + detail.x), 1.0, -(vSlope.y + detail.y)));

  /* Seen from below: a bright window straight up, dim glass around it. */
  if (!gl_FrontFacing) {
    vec3 down = -normal;
    float facing = clamp(dot(view, down), 0.0, 1.0);
    vec3 up = refract(-view, down, 1.33);
    vec3 through_ = dot(up, up) > 0.0 ? skyAt(normalize(vec3(up.x, abs(up.y), up.z)), 1.0) : vec3(0.0);
    float window = smoothstep(0.62, 0.78, facing);
    vec3 col = mix(uShallow * 0.35, through_ * vec3(0.55, 0.95, 1.0), window);
    col += uShallow * stirred * 0.5;
    gl_FragColor = vec4(col, mix(0.42, 0.22, window));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  float facing = clamp(dot(view, normal), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  fresnel *= mix(1.0, 0.72, smoothstep(20.0, 160.0, dist));
  vec3 bounce = reflect(-view, normal);
  bounce.y = abs(bounce.y);
  bounce = normalize(bounce + vec3(0.0, 0.02, 0.0));

  vec3 mirror = skyAt(bounce, 2.5 + 2.0 * smoothstep(10.0, 120.0, dist));
  vec4 cube = cubeMirror(vWorld, bounce);
  mirror = mix(mirror, cube.rgb, cube.a);

  /* Body colour: dark straight down, lit from inside where crests thin out. */
  float crest = smoothstep(-0.15, 0.95, vHeight + r1.z * 0.22);
  float back = pow(max(dot(-view, normalize(uKeyDir + vec3(0.0, 0.12, 0.0))), 0.0), 3.0);
  vec3 body = mix(uDeep, uShallow, 0.1 + 0.42 * crest * crest);
  body += uShallow * crest * back * (0.5 + 1.4 * uGlow);
  body += uShallow * 0.12 * max(normal.x * uKeyDir.x + normal.z * uKeyDir.z, 0.0);

  body *= 1.0 + relief * mix(0.9, 0.6, uNight);
  body += uShallow * max(relief, 0.0) * mix(0.3, 0.12, uNight);

  vec3 col = mix(body, mirror, fresnel);

  float aim = max(dot(bounce, uKeyDir), 0.0);
  float facets = 0.55 + 0.9 * max(r3.z + r2.z * 0.6, 0.0);
  col += uKeyColor * (pow(aim, 700.0) * 5.0 + pow(aim, 90.0) * 0.35) * facets * (1.0 - cube.a);

  float world = max(dot(bounce, uPlanetDir), 0.0);
  col += vec3(0.8, 0.5, 0.55) * pow(world, 60.0) * 0.12 * (1.0 - cube.a);

  /* Foam where the surface folds, torn up by the ripples. */
  float torn = r2.z * 0.5 + r3.z * 0.5 + r1.z * 0.3;
  float foam = smoothstep(0.34, 0.72, vFold + torn * 0.3) * smoothstep(-0.25, 0.5, torn);
  foam *= exp(-dist * 0.012);
  col = mix(col, uCloudLit * mix(0.8, 0.35, uNight), foam * 0.55);

  /* Living light: plankton, at night only. */
  const vec3 living = vec3(0.05, 0.85, 1.0);
  float drift = smoothstep(0.42, 0.78, noise3(vec3(p * 0.24 + r1.xy * 0.4, uTime * 0.05)));
  float motes = plankton(p * 4.2, 0.55) + 0.7 * plankton(p * 7.7 + 13.0, 0.5);
  float veil = drift * (0.35 + 0.65 * crest);
  col += living * uNight * veil * (0.1 + 2.0 * motes * nearness + 0.5 * foam);
  /* Plankton lights up where the water is disturbed: sparks, not a drawn line. */
  float sparks = plankton(p * 8.5 + 31.0, 0.85) + plankton(p * 14.0, 0.8);
  col += living * uNight * stirred * (0.16 + 1.5 * sparks);

  vec3 out_ = normalize(vec3(-view.x, 0.035, -view.z));
  float haze = 1.0 - exp(-pow(dist / 330.0, 1.5));
  col = mix(col, skyAt(out_, 3.0), haze);

  if (uIntro.z < 0.5) col = paint(paperSea(vRest), col, ahead);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
