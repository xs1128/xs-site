import { BODY, BODY_PARTS, BRIM_RADIUS, MATERIALS } from './figure';
import { LEAF_SUN, SAPLING_SCALE } from './measures';
import { MAX_RIPPLES } from './ripples';

const float = (value: number) => value.toFixed(4);

const HEADER = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 resolution;
uniform float horizon;
uniform float viewHeight;
uniform float flip;
uniform float clock;
uniform vec3 eye;
uniform mat3 axes;
uniform vec3 sunDisc;
uniform vec3 lightDir;
uniform float daylight;
uniform float starlight;
uniform float glow;
uniform float haze;
uniform float growth;
uniform float flight;
uniform vec3 skyHigh;
uniform vec3 skyLow;
uniform vec3 depths;
uniform vec3 bark;
uniform vec3 leaf;
uniform vec3 pale;
uniform vec3 cream;
uniform vec3 coral;
uniform vec3 accent;
uniform vec3 charcoal;
const vec4 LEAF_SUN = vec4(${[...LEAF_SUN.center, LEAF_SUN.radius].map(float).join(', ')});
const float SAPLING_SCALE = ${float(SAPLING_SCALE)};
`;

const NOISE = `
float random(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float random(vec3 p) {
  p = fract(p * vec3(0.1031, 0.11369, 0.13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(random(i), random(i + vec2(1, 0)), f.x),
    mix(random(i + vec2(0, 1)), random(i + vec2(1, 1)), f.x), f.y);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0.0, 1.0);
  return mix(
    mix(mix(random(i), random(i + o.yxx), f.x), mix(random(i + o.xyx), random(i + o.yyx), f.x), f.y),
    mix(mix(random(i + o.xxy), random(i + o.yxy), f.x), mix(random(i + o.xyy), random(i + o.yyy), f.x), f.y), f.z);
}
`;

const CAMERA = `
vec3 viewpoint() { return vec3(eye.xy, eye.z * flip); }
vec4 project(vec3 p) {
  vec3 seen = (vec3(p.xy, p.z * flip) - eye) * axes;
  float scale = 2.0 / viewHeight;
  return vec4(
    seen.x * scale * resolution.y / resolution.x,
    seen.z * scale + (1.0 - 2.0 * horizon) * seen.y,
    seen.y * 1.0002 - 0.1,
    seen.y);
}
`;

const RAY = `
vec3 rayThrough(vec2 pixel) {
  vec2 off = vec2(pixel.x - resolution.x * 0.5, pixel.y - (1.0 - horizon) * resolution.y);
  off *= viewHeight / resolution.y;
  return axes * vec3(off.x, 1.0, off.y);
}
`;

const SKY = `
const float STAR_ROWS = 50.0;
float dunes(vec2 way, float seed) {
  return noise(way * 2.7 + seed) * 0.75 + noise(way * 6.0 + 11.0 + seed) * 0.22;
}
vec3 farthest() { return mix(depths, skyLow, 0.93); }
float stars(vec3 ray, float height) {
  vec2 dome = ray.xz / (length(ray) + max(ray.y, -0.9)) * 2.0 / viewHeight * STAR_ROWS;
  vec2 cell = floor(dome);
  vec2 spot = vec2(random(cell), random(cell + 71.0)) * 0.8 + 0.1;
  float bright = random(cell + 13.0);
  float size = 0.02 + 0.06 * bright * bright + 0.6 * STAR_ROWS / resolution.y;
  return step(0.5, bright) * bright * smoothstep(size, 0.0, length(dome - cell - spot)) * smoothstep(0.02, 0.5, height);
}
vec3 sky(vec3 ray) {
  vec2 way = normalize(ray.xy);
  float rise = ray.z / length(ray.xy);
  float height = clamp(rise / (horizon * viewHeight), 0.0, 1.0);
  vec3 color = mix(skyLow, skyHigh, pow(height, 0.6));
  if (starlight > 0.0) color += cream * starlight * stars(ray, height);

  float cloud = noise(vec2(way.x * 3.2 + 1.0, rise * 26.0)) * 0.65 + noise(vec2(way.x * 9.0, rise * 70.0 + 4.0)) * 0.35;
  cloud = smoothstep(0.52, 0.86, cloud) * smoothstep(0.03, 0.2, rise) * smoothstep(0.75, 0.25, height);
  color = mix(color, mix(coral, cream, 0.45 + 0.3 * height), cloud * 0.34 * daylight);

  float ahead = max(ray.y, 1e-3);
  vec2 off = ray.y > 0.0 ? vec2(ray.x / ahead - sunDisc.x, sunDisc.y - ray.z / ahead) / sunDisc.z : vec2(99.0);
  float r = length(off);
  float outside = max(r - 1.0, 0.0);
  float halo = exp(-outside * 2.4) * 0.62 + exp(-outside * 0.75) * 0.3;
  color = mix(color, mix(cream, coral, 0.25 + 0.4 * (1.0 - haze)), halo * mix(0.35, 1.0, haze) * daylight);
  float mist = smoothstep(0.35, 0.9, noise(vec2(way.x * 2.2 + 3.0, rise * 30.0))) * smoothstep(-0.2, 0.9, off.y);
  float melt = smoothstep(0.0, 1.15, off.y);
  vec3 disc = mix(accent, mix(accent, cream, 0.42), melt * 0.8 + 0.12 * smoothstep(0.7, 1.0, r));
  float edge = 1.2 * viewHeight / resolution.y / sunDisc.z + 0.004;
  color = mix(color, disc, smoothstep(1.0 + edge, 1.0 - edge, r) * (1.0 - 0.6 * melt) * (1.0 - 0.45 * mist));

  float soft = viewHeight / resolution.y;
  float farDune = 0.075 * dunes(way, 2.0);
  float nearDune = 0.045 * dunes(way * 1.3, 7.0);
  color = mix(color, mix(skyLow, coral, 0.3 * daylight), smoothstep(farDune + soft, farDune - soft, rise));
  vec3 slope = mix(farthest(), mix(skyLow, coral, 0.5 * daylight), smoothstep(0.0, nearDune, rise));
  return mix(color, slope, smoothstep(nearDune + soft, nearDune - soft, rise));
}
`;

const FLIGHT = `
vec3 fly(vec3 home, float chance, out float gone) {
  gone = clamp(flight * 2.1 - chance * 1.1, 0.0, 1.0);
  if (gone <= 0.0) return home;
  float t = gone * gone * (3.0 - 2.0 * gone);
  float arc = sin(t * 3.14159);
  vec3 from = home - LEAF_SUN.xyz;
  float turn = atan(from.y, from.x) + t * (4.6 + chance * 2.4);
  float height = fract(chance * 41.0) * 2.0 - 1.0;
  float inside = LEAF_SUN.w * (0.5 + 0.38 * fract(chance * 17.0));
  float radius = mix(length(from.xy), inside * sqrt(1.0 - height * height), t) + arc * (1.3 + chance * 2.2);
  float up = mix(from.z, inside * height, t) + arc * (fract(chance * 7.0) - 0.35) * 2.4;
  return LEAF_SUN.xyz + vec3(cos(turn) * radius, sin(turn) * radius, up);
}
`;

const SWAY = `
vec2 sway(float z) {
  float height = z / 5.0;
  return vec2(sin(clock * 0.7 + height * 1.7), sin(clock * 0.53 + 2.0)) * 0.028 * height * height;
}
`;

const RIM = `
float rimLight(vec3 normal, vec3 ray) { return pow(1.0 - max(dot(normal, -ray), 0.0), 2.5); }
`;

const LEAF_COLOR = `
vec3 leafColor(vec3 normal, vec3 ray, float tint, float shelter, float lantern) {
  vec3 fresh = mix(leaf, coral, smoothstep(0.7, 1.0, tint) * 0.55);
  fresh = mix(fresh, leaf * vec3(0.8, 0.62, 0.62), smoothstep(0.35, 0.0, tint) * 0.85);
  vec3 wine = leaf * vec3(0.36, 0.2, 0.26);
  float facing = 0.4 + 0.3 * normal.z + 0.6 * max(dot(normal, lightDir), 0.0);
  float light = clamp(shelter * facing * 1.12, 0.0, 1.0);
  light = clamp(light + (tint - 0.5) * 0.22, 0.0, 1.0);
  vec3 color = mix(wine, fresh, smoothstep(0.1, 0.8, light));
  float through = pow(max(dot(ray, normalize(vec3(sunDisc.x, 1.0, sunDisc.y))), 0.0), 22.0) * smoothstep(0.25, 0.9, shelter + 0.3);
  color = mix(color, mix(accent, coral, 0.75), through * 0.75 * daylight);
  color = mix(color, mix(coral, cream, 0.3), smoothstep(0.82, 1.1, light + tint * 0.14) * 0.36 * daylight);
  color *= mix(0.4, 1.0, daylight);
  float heat = clamp(tint * 0.5 + (1.0 - shelter) * 0.9 - 0.1, 0.0, 1.0);
  vec3 lit = mix(accent * mix(0.72, 1.0, tint), mix(coral, cream, 0.5), heat * heat);
  return mix(color, lit, lantern);
}
`;

const LEAF_BLADE = `
vec3 paintBlade(vec3 color, vec2 blade) {
  float across = abs(blade.x);
  float pixel = fwidth(blade.x);
  color *= blade.x > 0.0 ? 1.1 : 0.92;
  color *= mix(0.84, 1.12, blade.y) * mix(1.0, 0.86, smoothstep(0.7, 1.0, across));
  float rib = smoothstep(0.07 + pixel, 0.05, across) * smoothstep(1.1, 0.4, pixel) * smoothstep(1.0, 0.75, blade.y);
  return mix(color, mix(color, coral, 0.55), rib * 0.45);
}
`;

const FULL_SCREEN = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

const backdrop = `${HEADER}
uniform sampler2D reflection;
uniform vec4 ripples[${MAX_RIPPLES}];
uniform int rippleCount;
uniform float rootRadius;
out vec4 fragment;
${NOISE}${SKY}${RAY}
vec2 noiseSlope(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 s = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
  float a = random(i), b = random(i + vec2(1, 0)), c = random(i + vec2(0, 1)), e = random(i + vec2(1, 1));
  return d * vec2(mix(b - a, e - c, s.y), mix(c - a, e - b, s.x));
}
vec2 waveSlope(vec2 p, float pixel) {
  vec2 slope = vec2(0.0);
  vec3 scales = vec3(1.1, 2.7, 6.5);
  vec3 heights = vec3(0.0156, 0.0132, 0.0108);
  for (int i = 0; i < 3; i++) {
    vec2 at = p * vec2(0.55, 1.5) * scales[i] + vec2(clock * 0.13, -clock * 0.09) * float(i + 1) + float(i) * 13.0;
    slope += noiseSlope(at) * heights[i] * smoothstep(0.5 / scales[i], 0.08 / scales[i], pixel);
  }
  for (int i = 0; i < rippleCount; i++) {
    vec4 ripple = ripples[i];
    vec2 off = p - ripple.xy;
    float r = length(off);
    float width = 0.07 + ripple.z * 0.05;
    float d = (r - ripple.z * 0.62) / width;
    slope += off / max(r, 0.02) * sin(d * 2.6) * exp(-d * d - ripple.z * 1.15) * ripple.w * 0.2;
  }
  float r = length(p);
  float nearRoots = smoothstep(rootRadius + 0.9, rootRadius, r) * smoothstep(0.3, 1.0, r);
  return slope + p / max(r, 0.1) * sin(r * 26.0 - clock * 1.6) * 0.012 * nearRoots;
}
vec3 water(vec3 ray) {
  float t = eye.z / -ray.z;
  vec2 p = eye.xy + ray.xy * t;
  float away = t * length(ray);
  float pixel = away * away * viewHeight / resolution.y / eye.z;
  vec2 slope = waveSlope(p, pixel);
  vec3 normal = normalize(vec3(-slope, 1.0));
  float fresnel = mix(0.5, 0.97, pow(1.0 - max(dot(-normalize(ray), normal), 0.0), 2.6));
  vec2 push = slope * vec2(0.42, 0.95) / (1.0 + away * 0.05);
  vec3 mirrored = texture(reflection, clamp(gl_FragCoord.xy / resolution + push, 0.002, 0.998)).rgb;
  vec3 body = mix(depths, mix(depths, charcoal, 0.32), smoothstep(9.0, 3.5, away));
  body *= 1.0 - 0.3 * exp(-0.9 * dot(p, p) / (rootRadius * rootRadius));
  vec3 color = mix(body, mirrored, fresnel);
  float glint = smoothstep(0.012, 0.05, slope.y) * smoothstep(0.35, 0.02, pixel);
  color = mix(color, mix(skyLow, cream, 0.5), glint * 0.4 * daylight);
  return mix(color, farthest(), smoothstep(14.0, 70.0, away));
}
void main() {
  vec3 ray = rayThrough(gl_FragCoord.xy);
  if (flip < 0.0) {
    fragment = vec4(sky(vec3(ray.xy, -ray.z)), 1.0);
    return;
  }
  vec3 color = ray.z >= 0.0 ? sky(ray) : water(ray);
  if (glow > 0.0) {
    vec3 squash = vec3(0.62, 0.7, 1.35);
    vec3 crown = (vec3(0.0, 0.0, 4.2) - eye) * squash;
    vec3 way = normalize(ray) * squash;
    vec3 gap = crown - way * max(dot(crown, way) / dot(way, way), 0.0);
    color = mix(color, accent, exp(-dot(gap, gap) * 0.16) * glow * 0.4 * (1.0 - 0.8 * flight));
  }
  fragment = vec4(color, 1.0);
}`;

const paste = `${HEADER}
uniform sampler2D backdrop;
out vec4 fragment;
${NOISE}
void main() {
  vec3 color = texture(backdrop, gl_FragCoord.xy / resolution).rgb;
  fragment = vec4(color + (random(gl_FragCoord.xy) - 0.5) / 110.0, 1.0);
}`;

const woodVertex = `${HEADER}
in vec3 middle;
in vec3 offset;
in vec3 normal;
in vec3 skin;
out vec3 position;
out vec3 outward;
out vec2 coat;
out float radius;
${CAMERA}${SWAY}
void main() {
  float thickness = smoothstep(skin.z, skin.z + 0.14, growth + 0.02) * mix(0.62, 1.0, growth);
  position = (middle + offset * thickness) * mix(SAPLING_SCALE, 1.0, growth);
  position.xy += sway(position.z);
  outward = normal;
  coat = skin.xy + 3.0;
  radius = length(offset) * thickness;
  gl_Position = project(position);
}`;

const woodFragment = `${HEADER}
in vec3 position;
in vec3 outward;
in vec2 coat;
in float radius;
out vec4 fragment;
${NOISE}${CAMERA}${RIM}
float ridges(vec2 c) {
  return noise(vec2(c.y * 2.6, c.x * 3.4)) * 0.52
    + noise(vec2(c.y * 6.0 + 7.0, c.x * 11.0)) * 0.32
    + noise(vec2(c.y * 15.0 + 3.0, c.x * 24.0)) * 0.16;
}
void main() {
  if (position.z < 0.0) discard;
  vec3 ray = normalize(position - viewpoint());
  vec3 normal = normalize(outward);
  float detail = smoothstep(0.008, 0.05, radius);
  float ridge = 0.5;
  vec3 color = bark;
  if (detail > 0.0) {
    ridge = ridges(coat);
    if (flip > 0.0) {
      vec3 side = normalize(cross(abs(normal.z) < 0.9 ? vec3(0, 0, 1) : vec3(1, 0, 0), normal));
      float across = ridges(coat + vec2(0.0, 0.1)) - ridge;
      float along = ridges(coat + vec2(0.06, 0.0)) - ridge;
      normal = normalize(normal + (side * across + cross(normal, side) * along) * 2.6 * detail);
    }
    color *= mix(1.03, 0.42 + 1.22 * ridge, detail);
    float wart = smoothstep(0.7, 0.82, noise(vec2(coat.y * 5.0, coat.x * 24.0))) * detail;
    color = mix(color, mix(pale, bark, 0.45), wart * 0.55);
    float lichen = smoothstep(0.35, 0.95, normal.z + ridge * 0.5 - 0.25) * detail;
    color = mix(color, mix(pale, coral, 0.25) * 0.8, lichen * 0.3);
  }
  float tide = position.z + (ridge - 0.5) * 0.12;
  color = mix(color, mix(pale, bark, 0.35), smoothstep(0.1, 0.0, abs(tide - 0.42)) * 0.34);
  color *= mix(0.42, 1.0, smoothstep(0.05, 0.36, tide));

  float shelter = mix(0.5, 1.0, smoothstep(0.1, 1.2, length(position.xy))) * mix(1.0, 0.62, smoothstep(2.4, 4.4, position.z));
  float direct = max(dot(normal, lightDir), 0.0);
  vec3 ambient = mix(skyHigh, vec3(1.0), 0.3 * daylight) * (0.6 + 0.3 * normal.z) * mix(0.55, 1.0, daylight);
  vec3 lit = color * shelter * (ambient + depths * 0.22 * max(-normal.z, 0.0));
  lit += color * direct * daylight * vec3(1.35, 1.08, 0.86) * mix(0.6, 1.0, shelter);
  lit = mix(lit, mix(coral, cream, 0.35), rimLight(normal, ray) * smoothstep(-0.25, 0.55, dot(normal, lightDir)) * 0.5 * daylight);
  if (glow > 0.0) {
    vec3 lamp = vec3(0.0, -0.6, 3.5) - position;
    float warmth = max(dot(normal, normalize(lamp)) * 0.6 + 0.4, 0.0) / (1.0 + 0.16 * dot(lamp, lamp));
    lit = mix(lit, accent * (0.35 + 0.9 * ridge), min(warmth * glow * 1.1, 0.85));
  }
  fragment = vec4(lit, 1.0);
}`;

const leafVertex = `${HEADER}
in vec2 shape;
in vec3 home;
in vec3 stalk;
in vec3 facing;
in vec3 traits;
in vec2 bud;
uniform float leafScale;
out vec3 shade;
out vec2 blade;
${CAMERA}${FLIGHT}${SWAY}${LEAF_COLOR}
void main() {
  float born = bud.x, chance = bud.y;
  float size = traits.x, tint = traits.y, shelter = traits.z;
  float open = smoothstep(born, born + 0.1, growth);
  vec3 root = home * mix(SAPLING_SCALE, 1.0, growth);
  root.xy += sway(root.z);
  float gust = sin(clock * 1.3 + home.x * 0.9 + home.y * 0.6) * 0.5 + 0.5;

  float falling = 0.0;
  if (chance < 0.005 && open > 0.0) {
    float t = fract(clock * 0.075 + chance * 900.0);
    falling = smoothstep(0.0, 0.06, t);
    root.z = max(root.z - root.z * t * (0.75 + 0.25 * t), 0.01);
    root.xy += vec2(t * 0.9 + sin(t * 15.0 + chance * 5000.0) * 0.22, sin(t * 11.0) * 0.2 - t * 0.3) * falling;
  }
  float gone;
  root = fly(root, chance, gone);

  float roll = sin(clock * (3.0 + chance * 3.0) + chance * 40.0) * (0.06 + 0.16 * gust)
    + gone * (clock * (1.0 + chance * 2.0) + 9.0 * chance)
    + falling * sin(clock * 1.7 + chance * 3000.0) * 1.4;
  vec3 along = normalize(stalk + vec3(0.0, 0.0, -0.1 * gust));
  vec3 level = normalize(cross(along, facing));
  vec3 across = level * cos(roll) + cross(level, along) * sin(roll);
  vec3 up = cross(across, along);
  float width = sqrt(max(sin(3.14159 * mix(shape.y, shape.y * shape.y, 0.25)), 0.0)) * 0.24;
  float scale = size * leafScale * open * mix(0.72, 1.0, growth) * mix(1.0, 0.72, gone);
  vec3 position = root + scale * (
    along * shape.y
    + across * shape.x * width
    + up * (abs(shape.x) * width * 0.35 - shape.y * shape.y * 0.16));

  vec3 ray = normalize(position - viewpoint());
  vec3 normal = normalize(up - across * shape.x * 0.35);
  normal = normalize(mix(faceforward(normal, ray, normal), facing, 0.62));
  float lantern = clamp(glow * (0.25 + 0.75 * step(chance, glow)) + gone, 0.0, 1.0);
  shade = leafColor(normal, ray, tint, shelter, lantern);
  blade = shape;
  gl_Position = project(position);
}`;

const leafFragment = `${HEADER}
in vec3 shade;
in vec2 blade;
out vec4 fragment;
${LEAF_BLADE}
void main() { fragment = vec4(paintBlade(shade, blade), 1.0); }`;

const raftVertex = `${HEADER}
in vec2 shape;
in vec4 spot;
in vec2 luck;
uniform float shadow;
out vec3 shade;
out vec2 blade;
out float airborne;
${CAMERA}${FLIGHT}${LEAF_COLOR}
void main() {
  float turn = spot.z, size = spot.w;
  float tint = luck.x, chance = luck.y;
  float width = pow(max(sin(3.14159 * shape.y), 0.0), 0.8) * 0.27;
  vec2 lying = vec2(shape.x * width, shape.y - 0.5) * size;
  float curl = (shape.x * shape.x * 0.05 + (shape.y - 0.5) * (shape.y - 0.5) * 0.16) * size;
  float c = cos(turn), s = sin(turn);
  vec3 off = vec3(lying.x * c - lying.y * s, lying.x * s + lying.y * c, curl);
  vec3 position = fly(vec3(spot.xy, 0.012), chance, airborne);
  float spin = airborne * (clock * 2.0 + chance * 30.0);
  off.yz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * off.yz;
  position += off;
  if (shadow > 0.0) position = vec3(position.xy + vec2(0.007, -0.011), 0.002);
  vec3 ray = normalize(position - eye);
  float shelter = 0.42 + 0.58 * fract(chance * 13.0) + 0.1 * shape.y;
  shade = leafColor(vec3(shape.x * 0.25, 0.1, 0.96), ray, tint, shelter, clamp(glow * 0.4 + airborne, 0.0, 1.0));
  blade = shape;
  gl_Position = project(position);
}`;

const raftFragment = `${HEADER}
in vec3 shade;
in vec2 blade;
in float airborne;
uniform float shadow;
out vec4 fragment;
${LEAF_BLADE}
void main() {
  if (shadow > 0.0) {
    if (airborne > 0.0) discard;
    fragment = vec4(charcoal * 0.5, 0.2);
    return;
  }
  fragment = vec4(paintBlade(shade, blade), 1.0);
}`;

const personVertex = `${HEADER}
in vec2 corner;
uniform vec4 bounds;
${CAMERA}
void main() {
  float reach = bounds.w * 1.15 * 2.0 / viewHeight;
  gl_Position = project(bounds.xyz) + vec4(corner * reach * vec2(resolution.y / resolution.x, 1.0), 0.0, 0.0);
}`;

const parts = BODY_PARTS.map((name) => BODY[name]);
const indexOfPart = (name: (typeof BODY_PARTS)[number]) =>
  BODY_PARTS.indexOf(name);
const materialConstants = MATERIALS.map(
  (name, i) => `const int ${name.toUpperCase()} = ${i};`,
).join('\n');

const personFragment = `${HEADER}
uniform vec3 bones[${parts.length * 2}];
uniform vec4 bounds;
uniform vec3 crown;
uniform vec3 gaze;
uniform vec2 chest;
out vec4 fragment;
${materialConstants}
const int PARTS = ${parts.length};
const int HAT_PART = ${indexOfPart('hat')};
const int FACE_PART = ${indexOfPart('face')};
const float RADII[PARTS * 2] = float[](${parts.flatMap(({ from, to }) => [float(from), float(to)]).join(', ')});
const int MATERIAL[PARTS] = int[](${parts.map(({ material }) => material).join(', ')});
const float BRIM_RADIUS = ${float(BRIM_RADIUS)};
${NOISE}${RAY}${CAMERA}${RIM}
int touched = 0;
float distanceTo(vec3 p) {
  float body = 1e3, coat = 1e3;
  for (int i = 0; i < PARTS; i++) {
    vec3 a = p - bones[2 * i], b = bones[2 * i + 1] - bones[2 * i];
    float t = clamp(dot(a, b) / dot(b, b), 0.0, 1.0);
    float d = length(a - b * t) - mix(RADII[2 * i], RADII[2 * i + 1], t);
    if (MATERIAL[i] == COAT) {
      float blend = max(0.018 - abs(coat - d), 0.0) / 0.018;
      coat = min(coat, d) - blend * blend * 0.0045;
    } else if (d < body) {
      body = d;
      touched = MATERIAL[i];
    }
  }
  if (coat < body) {
    body = coat;
    touched = COAT;
  }
  vec3 q = p - bones[2 * HAT_PART];
  float up = dot(q, crown);
  float outward = length(q - crown * up);
  float droop = abs(up + outward * outward * 2.2);
  float brim = length(vec2(max(outward - BRIM_RADIUS, 0.0), max(droop - 0.0015, 0.0))) - 0.002;
  if (brim < body) {
    body = brim;
    touched = HAT;
  }
  return body;
}
vec3 normalAt(vec3 p) {
  vec3 normal = vec3(0.0);
  for (int n = 0; n < 4; n++) {
    vec3 e = vec3(((n + 3) >> 1) & 1, (n >> 1) & 1, n & 1) * 2.0 - 1.0;
    normal += e * distanceTo(p + e * 0.0012);
  }
  return normalize(normal + 1e-6);
}
vec3 clothColor(int material, vec3 p, vec3 local, out float dye) {
  vec3 slate = pale * vec3(0.31, 0.34, 0.38);
  vec3 linen = mix(pale, cream, 0.45);
  dye = 0.0;
  if (material == COAT) {
    vec3 torso = bones[1] - bones[0], at = p - bones[0];
    float high = dot(at, torso) / dot(torso, torso);
    if (abs(high - 0.36) < 0.05 && length(at - torso * high) < 0.029) return slate * 0.55;
    dye = 0.24;
    float buttons = smoothstep(0.0025, 0.001, abs(local.x)) * step(0.0, local.y) * step(local.z, 0.12);
    return accent * 0.9 * (1.0 - 0.3 * buttons);
  }
  if (material == TROUSERS) return slate * 0.95;
  if (material == BOOTS) return pale * vec3(0.3, 0.2, 0.15);
  if (material == PACK) return mix(slate, pale, 0.28) * vec3(1.0, 0.9, 0.74);
  if (material == SCARF) return linen * vec3(0.94, 0.88, 0.78);
  vec3 onHat = p - bones[2 * HAT_PART];
  if (material == HEAD) {
    bool hair = p.z > bones[2 * FACE_PART].z - 0.03 && dot(onHat, gaze) < 0.004;
    return pale * (hair ? vec3(0.16, 0.13, 0.12) : vec3(0.86, 0.6, 0.46));
  }
  float up = dot(onHat, crown);
  bool ribbon = up > 0.002 && up < 0.013 && length(onHat - crown * up) < 0.024;
  return ribbon ? linen * 0.9 : slate * 0.8;
}
void main() {
  vec3 ray = rayThrough(gl_FragCoord.xy);
  ray.z *= flip;
  float raySquared = dot(ray, ray);
  vec3 from = viewpoint();
  vec3 toBody = bounds.xyz - from;
  float middle = dot(toBody, ray) / raySquared;
  float gap = length(toBody - ray * middle);
  bool tooClose = random(gl_FragCoord.xy) < smoothstep(1.2, 0.6, length(toBody));
  if (gap > bounds.w || middle < 0.0 || tooClose) discard;

  float halfWay = sqrt((bounds.w * bounds.w - gap * gap) / raySquared);
  float t = max(middle - halfWay, 0.0);
  float pixel = viewHeight / resolution.y * middle;
  float nearest = 9.0, best = t;
  bool hit = false;
  for (int n = 0; n < 56 && t < middle + halfWay; n++) {
    float d = distanceTo(from + ray * t);
    if (d < nearest) {
      nearest = d;
      best = t;
    }
    if (d < max(0.0006, 0.3 * pixel)) {
      hit = true;
      break;
    }
    t += d * 0.9 / sqrt(raySquared);
  }
  float cover = hit ? 1.0 : 1.0 - smoothstep(0.3, 1.1, nearest / pixel);
  vec3 p = from + ray * best;
  if (cover < 0.02 || p.z < 0.0) discard;

  distanceTo(p);
  int material = touched;
  vec3 normal = normalAt(p);
  vec3 off = p - bounds.xyz;
  vec3 local = vec3(dot(off.xy, vec2(chest.y, -chest.x)), dot(off.xy, chest), off.z);
  float dye;
  vec3 color = clothColor(material, p, local, dye);
  if (material == COAT || material == TROUSERS) {
    vec3 stretch = vec3(62.0, 62.0, 17.0);
    vec3 fold = vec3(noise(local * stretch), noise(local.yxz * stretch + 7.0), 0.5) - 0.5;
    normal = normalize(normal + fold * 0.75);
  }
  color *= 0.9 + 0.2 * noise(local * 190.0);

  ray = normalize(ray);
  float shelter = 0.5 + 0.5 * smoothstep(0.0, 0.018, distanceTo(p + normal * 0.02));
  float towardsLight = dot(normal, lightDir);
  vec3 ambient = mix(skyHigh, vec3(1.0), 0.35 * daylight) * (0.62 + 0.26 * normal.z) * mix(0.5, 1.0, daylight);
  vec3 lit = color * shelter * (ambient + depths * 0.2);
  lit += color * max(towardsLight, 0.0) * daylight * vec3(1.1, 1.0, 0.86);
  lit = mix(lit, mix(coral, cream, 0.5), rimLight(normal, ray) * smoothstep(-0.3, 0.5, towardsLight) * 0.4 * daylight);
  lit = mix(lit, accent * (0.62 + 0.5 * dot(lit, vec3(0.6, 0.3, 0.1))), dye);
  lit = mix(lit, accent * (0.3 + color), glow * 0.35 * max(normal.z * 0.6 + 0.4, 0.0));
  lit *= mix(0.6, 1.0, smoothstep(0.0, 0.05, p.z));
  vec4 place = project(p);
  gl_FragDepth = clamp(place.z / place.w * 0.5 + 0.5, 0.0, 1.0);
  fragment = vec4(lit, cover);
}`;

const boatVertex = `${HEADER}
in vec3 paper;
uniform vec3 boat;
out vec3 position;
${CAMERA}
void main() {
  vec3 p = paper;
  float roll = sin(clock * 1.3) * 0.07, pitch = sin(clock * 0.9 + 1.0) * 0.06;
  p.xz = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p.xz;
  p.yz = mat2(cos(pitch), sin(pitch), -sin(pitch), cos(pitch)) * p.yz;
  float c = cos(boat.z), s = sin(boat.z);
  position = vec3(p.x * c + p.y * s + boat.x, p.y * c - p.x * s + boat.y, p.z - 0.012 + sin(clock * 1.1) * 0.006);
  gl_Position = project(position);
}`;

const boatFragment = `${HEADER}
in vec3 position;
out vec4 fragment;
${CAMERA}
void main() {
  if (position.z < 0.0) discard;
  vec3 ray = position - viewpoint();
  vec3 normal = normalize(cross(dFdx(position), dFdy(position)));
  normal = faceforward(normal, ray, normal);
  float towardsLight = dot(normal, lightDir);
  vec3 color = mix(cream, vec3(1.0), 0.35) * (0.8 + 0.12 * normal.z + 0.36 * max(towardsLight, 0.0)) * mix(0.45, 1.0, daylight);
  color = mix(color, mix(coral, cream, 0.6), max(-towardsLight, 0.0) * 0.4 * daylight);
  color = mix(color, accent * 0.9, glow * 0.45);
  fragment = vec4(color * mix(0.7, 1.0, smoothstep(0.0, 0.03, position.z)), 1.0);
}`;

const leafSun = `${HEADER}
out vec4 fragment;
${RAY}${CAMERA}
void main() {
  vec3 ray = rayThrough(gl_FragCoord.xy);
  ray.z *= flip;
  vec3 to = LEAF_SUN.xyz - viewpoint();
  float along = dot(to, ray) / dot(ray, ray);
  if (along < 0.0) discard;
  float r = length(to - ray * along) / LEAF_SUN.w;
  float edge = fwidth(r);
  float disc = smoothstep(1.0 + edge, 1.0 - edge, r) * smoothstep(0.62, 1.0, flight);
  float halo = exp(-max(r - 0.6, 0.0) * 1.5) * smoothstep(0.1, 0.9, flight) * 0.62;
  fragment = vec4(accent, max(disc, halo * (1.0 - disc)));
}`;

export const SHADERS = {
  backdrop: { vertex: FULL_SCREEN, fragment: backdrop },
  paste: { vertex: FULL_SCREEN, fragment: paste },
  wood: { vertex: woodVertex, fragment: woodFragment },
  leaf: { vertex: leafVertex, fragment: leafFragment },
  raft: { vertex: raftVertex, fragment: raftFragment },
  person: { vertex: personVertex, fragment: personFragment },
  boat: { vertex: boatVertex, fragment: boatFragment },
  leafSun: { vertex: FULL_SCREEN, fragment: leafSun },
};
