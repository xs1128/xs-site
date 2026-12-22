import { SPREAD, type StoneLetters } from './stone-letters';
import { APART, HORIZON, PERSON, PILE } from './stone-pile';
import { PRINTS, type Patch } from './prints';
import { TRAIL } from './wanderer';

const vertexSource = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

// Everything is worked out per pixel: a ray from the eye meets a stone, the sand
// or the sky, and from there a second ray looks for the sun.
const fragmentSource = `#version 300 es
precision highp float;
out vec4 shown;
uniform vec2 size;
uniform float horizon; // from the top, 0 to 1
uniform float view; // how much the screen's height takes in
uniform vec3 eye; // across, back, up
uniform mat3 gaze; // right, ahead, up
uniform vec2 beam; // sideways and back, for each step up towards the sun
uniform vec3 sun; // centre and radius, in pixels from the top left
uniform vec4 lit; // light, stars, ember, haze
uniform vec2 word; // how far the shadow has turned into the X, and the S
uniform vec3 skyHigh;
uniform vec3 skyLow;
uniform vec3 sand;
uniform vec3 shade;
uniform vec3 stone;
uniform vec3 ember;
uniform vec3 brand[3]; // cream, soft orange, accent
uniform sampler2D letters;
uniform vec3 places[5];
uniform mat3 turns[5]; // from the world into each stone
uniform vec4 ball; // the red one: centre and radius
uniform vec4 who; // the person: feet, and the swing of the legs
uniform float climb;
uniform float touch; // his hands on the red stone
uniform vec4 loose; // the stone he can push
uniform sampler2D trail; // what is pressed into the sand
uniform int samples; // per pixel: more once the sun rests

const vec2 SPREAD = vec2(${SPREAD.width.toFixed(2)}, ${SPREAD.depth.toFixed(2)});
const float EDGE = ${SPREAD.edge.toFixed(2)};
const float APART = ${APART.toFixed(2)};
const float RINGS = 3.0;
const float TRAIL = ${TRAIL.toFixed(1)};
const vec3 SIZES[5] = vec3[5](${PILE.map(({ size }) => `vec3(${size.map((n) => n.toFixed(2))})`)});
const float DARK[5] = float[5](${PILE.map(({ dark }) => dark.toFixed(2))});
const float TALL = ${PERSON.tall.toFixed(2)};

float random(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(random(i), random(i + vec2(1, 0)), f.x),
    mix(random(i + vec2(0, 1)), random(i + vec2(1, 1)), f.x), f.y);
}

float random(vec3 p) {
  p = fract(p * vec3(0.1031, 0.11369, 0.13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0.0, 1.0);
  return mix(
    mix(mix(random(i), random(i + o.yxx), f.x), mix(random(i + o.xyx), random(i + o.yyx), f.x), f.y),
    mix(mix(random(i + o.xxy), random(i + o.yxy), f.x), mix(random(i + o.xyy), random(i + o.yyy), f.x), f.y), f.z);
}

// How far a spot on the sand lies from each letter's ink.
vec2 ink(vec2 at) {
  vec2 whole = SPREAD + 2.0 * EDGE;
  vec2 uv = vec2(at.x, -at.y) / whole + 0.5;
  vec2 held = clamp(uv, 0.004, 0.996);
  return textureLod(letters, held, 0.0).rg
    + length((uv - held) * whole);
}

// River stones: ellipsoids, a little out of true.
float pebble(vec3 p, int i) {
  vec3 q = turns[i] * (p - places[i]);
  float level = length(q / SIZES[i]);
  float slope = length(q / (SIZES[i] * SIZES[i]));
  return level * (level - 1.0) / max(slope, 1e-3)
    + (noise(q * 1.3 + float(i) * 7.0) - 0.5) * 0.13;
}
// The nearest thing but one: stones, the red one, and the sand.
float others(vec3 p, int self) {
  float d = p.z;
  for (int i = 0; i < 5; i++) if (i != self) d = min(d, pebble(p, i));
  return self == 5 ? d : min(d, length(p - ball.xyz) - ball.w);
}

// How close the lowest stones come to a spot on the sand.
float resting(vec3 p) {
  float d = 1e3;
  for (int i = 0; i < 3; i++) d = min(d, pebble(p, i));
  return d;
}

// How far a sunbeam through this spot misses every stone; below zero it hits.
float miss(vec3 p, int self) {
  vec3 way = vec3(beam, 1.0);
  float d = 1e3;
  for (int i = 0; i < 7; i++) {
    if (i == self) continue;
    vec3 from, along; float wide;
    if (i > 4) {
      vec4 orb = i == 5 ? ball : loose;
      from = (p - orb.xyz) / orb.w; along = way / orb.w; wide = orb.w;
    }
    else {
      from = turns[i] * (p - places[i]) / SIZES[i];
      along = turns[i] * way / SIZES[i];
      wide = (SIZES[i].x + SIZES[i].z) * 0.5;
    }
    float t = max(-dot(from, along) / dot(along, along), 0.0);
    d = min(d, (length(from + along * t) - 1.0) * wide);
  }
  return d;
}

// The far edge of the sand, where it meets the sky.
vec3 farthest() { return mix(sand, skyLow, 0.55 * lit.w); }

// Read along a circle, so the hills close behind one's back.
float dunes(vec2 way, float seed) {
  return noise(way * 2.7 + seed) * 0.75 + noise(way * 6.0 + 11.0 + seed) * 0.22;
}

vec3 sky(vec2 pixel, vec3 ray) {
  vec2 way = normalize(ray.xy);
  float rise = ray.z / length(ray.xy);
  float up = clamp(rise / (horizon * view), 0.0, 1.0);
  vec3 colour = mix(skyLow, skyHigh, pow(up, 0.6));
  if (lit.y > 0.0) {
    // Stars lie on the dome, so they stay put while the head turns.
    vec2 dome = ray.xz / (length(ray) + max(ray.y, -0.9)) * 2.0 * size.y / view;
    vec2 cell = floor(dome / 26.0);
    vec2 spot = (vec2(random(cell), random(cell + 71.0)) * 0.8 + 0.1) * 26.0;
    float bright = random(cell + 13.0);
    float r = length(dome - cell * 26.0 - spot);
    colour += brand[0] * lit.y * step(0.5, bright) * bright * smoothstep(0.4 + 1.7 * bright * bright, 0.0, r) * smoothstep(0.02, 0.5, up);
  }
  // One big sun. Its glow lifts it off the sky, and it melts into the haze low
  // down, with thin mist across.
  vec2 off = (pixel - sun.xy) / sun.z;
  float r = length(off);
  float glow = exp(-max(r - 1.0, 0.0) * 2.4) * 0.62 + exp(-max(r - 1.0, 0.0) * 0.75) * 0.3;
  colour = mix(colour, mix(brand[0], brand[1], 0.25 + 0.4 * (1.0 - lit.w)), glow * mix(0.35, 1.0, lit.w) * lit.x);
  float mist = smoothstep(0.35, 0.9, noise(vec2(way.x * 2.2 + 3.0, rise * 30.0))) * smoothstep(-0.2, 0.9, off.y);
  float melt = smoothstep(0.0, 1.15, off.y);
  vec3 orb = mix(brand[2], mix(brand[2], brand[0], 0.42), melt * 0.8 + 0.12 * smoothstep(0.7, 1.0, r));
  float edge = 1.2 / sun.z + 0.012;
  colour = mix(colour, orb, smoothstep(1.0 + edge, 1.0 - edge, r) * (1.0 - 0.6 * melt) * (1.0 - 0.45 * mist));

  float far = 0.075 * dunes(way, 2.0);
  float near = 0.045 * dunes(way * 1.3, 7.0);
  float soft = view / size.y;
  colour = mix(colour, mix(skyLow, brand[1], 0.3 * lit.x), smoothstep(far + soft, far - soft, rise));
  vec3 slope = mix(farthest(), mix(skyLow, brand[1], 0.5 * lit.x), smoothstep(0.0, near, rise));
  colour = mix(colour, slope, smoothstep(near + soft, near - soft, rise));
  return colour;
}

vec3 ground(vec3 p, float away) {
  // Raked: rings round the stone, straight lines beyond.
  vec2 middle = p.xy;
  float ring = length(middle);
  float straight = step(RINGS, ring);
  float line = mix(ring, p.y, straight) + (noise(p.xy * 2.3) - 0.5) * 0.05;
  vec2 across = mix(middle / max(ring, 0.01), vec2(0.0, 1.0), straight);
  // A rake leaves narrow grooves between rounded ridges.
  float place = fract(line / 0.42) - 0.5;
  float pixel = away * away * view / size.y / eye.z;
  float clear = smoothstep(0.2, 0.05, pixel)
    * (1.0 - 0.9 * smoothstep(0.3, 0.0, abs(ring - RINGS)));
  float tilt = place * (0.9 + 0.5 * abs(place)) * clear;
  float groove = smoothstep(0.34, 0.5, abs(place)) * clear;
  // Footprints, and where the loose stone rolled.
  vec2 print = p.xy / TRAIL + 0.5;
  vec2 step1 = vec2(0.0012, 0.0);
  float pressed = 0.0;
  vec2 bank = vec2(0.0);
  if (max(abs(p.x), abs(p.y)) < TRAIL * 0.5) {
    pressed = textureLod(trail, print, 0.0).r;
    bank = vec2(
      textureLod(trail, print + step1, 0.0).r - textureLod(trail, print - step1, 0.0).r,
      textureLod(trail, print + step1.yx, 0.0).r - textureLod(trail, print - step1.yx, 0.0).r);
    tilt *= 1.0 - 0.8 * pressed;
    groove *= 1.0 - pressed;
  }
  // Loose grains tip every way; coarser clumps lie among them.
  float near = smoothstep(0.05, 0.008, pixel);
  vec2 cell = floor(p.xy * 46.0);
  vec2 clump = floor(p.xy * 21.0 + 9.0);
  vec2 grit = (vec2(random(cell), random(cell + 37.0)) - 0.5) * 0.62
    + (vec2(random(clump), random(clump + 11.0)) - 0.5) * 0.3;
  // Seen from close by, the grains are finer still.
  float closeby = smoothstep(0.0055, 0.003, away * view / size.y);
  vec2 speck = floor(p.xy * 150.0);
  grit = mix(grit, (vec2(random(speck), random(speck + 37.0)) - 0.5) * 0.7, closeby * 0.85);
  float under = smoothstep(0.0016, 0.0007, away * view / size.y);
  if (under > 0.0) {
    vec2 dust = floor(p.xy * 520.0);
    grit = mix(grit, (vec2(random(dust), random(dust + 37.0)) - 0.5) * 0.75, under * 0.9);
  }
  vec3 normal = normalize(vec3(-across * tilt + grit * near + bank * 0.9, 1.0));
  vec3 towards = normalize(vec3(beam, 1.4));
  float bright = 1.0 + 0.62 * (dot(normal, towards) / towards.z - 1.0);
  bright = clamp(bright, 0.62, 1.24) * (1.0 - 0.16 * groove) * (1.0 - 0.24 * pressed);
  bright += (random(cell + 5.0) - 0.5) * 0.1 * near * (1.0 - closeby);
  vec3 colour = sand * bright;
  // Firelight from the stone, grazing the ridges outwards.
  if (lit.y > 0.0) {
    vec3 fire = vec3(-middle, 1.3);
    float fall = 1.0 / (1.0 + ring * ring * 0.42);
    float graze = max(dot(normal, normalize(fire)), 0.0);
    float warmth = lit.y * fall * graze * 1.5;
    // Mixed, not added: added light clips to yellow.
    colour = mix(colour, brand[2], min(warmth * 1.1, 0.95) * (1.0 - 0.5 * groove));
  }
  // The stones' own shadow, until the sun reaches the hour where it melts into a
  // letter.
  float shut = miss(p, -1);
  if (word.x + word.y > 0.0) {
    vec2 ends = vec2(ink(p.xy - vec2(APART, 0.0)).x, ink(p.xy + vec2(APART, 0.0)).y);
    float letter = word.x > word.y ? ends.x : ends.y;
    shut = mix(clamp(shut, -0.7, 0.9), letter, max(word.x, word.y));
  }
  float lets = smoothstep(-0.05, 0.09, shut);
  // The person's shadow: a line from the feet, away from the sun.
  vec2 fallen = -beam * TALL;
  vec2 off = p.xy - who.xy + beam * who.z;
  float along = clamp(dot(off, fallen) / max(dot(fallen, fallen), 1e-4), 0.0, 1.0);
  float slim = mix(0.05, 0.04, along);
  lets = min(lets, smoothstep(slim - 0.012, slim + 0.03, length(off - fallen * along)));
  vec3 dark = mix(shade, ember, lit.z) * (1.0 + (bright - 1.0) * 0.6);
  colour = mix(colour, dark, (1.0 - lets) * lit.x);
  // Where a stone comes down, the sky can't reach.
  colour *= 0.42 + 0.58 * smoothstep(-0.02, 0.6, resting(p));
  colour *= 0.5 + 0.5 * smoothstep(0.02, 0.2, length(p - loose.xyz) - loose.w + 0.05);
  return mix(colour, farthest(), smoothstep(12.0, 60.0, away));
}

// Light on matte stone: number 5 is the red one.
vec3 shadeStone(vec3 p, vec3 normal, vec3 face, vec3 ray, int i) {
  float shelter = 0.22;
  for (int n = 0; n < 2; n++) {
    float off = n == 0 ? 0.12 : 0.5;
    shelter += clamp(others(p + normal * off, i) / off, 0.0, 1.0) * (n == 0 ? 0.351 : 0.429);
  }
  vec3 towards = normalize(vec3(beam, 1.0));
  float direct = max(dot(normal, towards), 0.0);
  if (direct > 0.0 && lit.x > 0.0) direct *= smoothstep(-0.03, 0.1, miss(p + normal * 0.02, i));
  vec3 colour = face * shelter * (
    mix(skyHigh, vec3(1.0), 0.35 * lit.x) * (0.5 + 0.24 * normal.z)
    + sand * (0.26 - 0.24 * normal.z));
  colour += face * direct * lit.x * 1.05 * vec3(1.0, 0.94, 0.86);
  // The low sun stands behind: a warm rim.
  float rim = pow(1.0 - max(dot(normal, -normalize(ray)), 0.0), 3.0);
  colour += mix(brand[1], brand[0], 0.5) * rim * lit.x * shelter * 0.3 * smoothstep(-0.3, 0.5, dot(normal, towards));
  if (lit.y > 0.0) {
    vec3 moon = normalize(vec3(-0.62, -0.5, 0.7));
    colour += face * mix(brand[0], skyHigh, 0.35) * lit.y * shelter * 0.62 * (0.3 + max(dot(normal, moon), 0.0));
  }
  // The red one keeps the accent's colour, even in its own shade.
  if (i == 5) colour = mix(colour, brand[2] * (0.62 + 0.5 * dot(colour, vec3(0.6, 0.3, 0.1))), 0.6);
  if (i != 5) {
    // By night the red one lights its neighbours: brighter means paler, never
    // yellow.
    vec3 heart = ball.xyz - p;
    float gap = max(length(heart) - ball.w, 0.0);
    float hot = (0.35 + 0.65 * face.r) * mix(0.1, 1.0, max(lit.y, touch * 0.55))
      * max(dot(normal, normalize(heart)) + 0.12, 0.0) * 2.6 / (1.0 + gap * gap * 2.2);
    colour = mix(colour, brand[2] * (0.75 + 0.25 * face.r / max(stone.r, 0.1)), min(hot, 0.9));
    colour = mix(colour, mix(brand[2], brand[0], 0.45), smoothstep(1.0, 3.2, hot) * 0.6);
  }
  return colour;
}

// Fine grain, tipped every way.
vec3 grainy(vec3 normal, vec3 q, float amount) {
  return normalize(normal + (vec3(noise(q * 34.0), noise(q * 34.0 + 9.0), noise(q * 34.0 + 17.0)) - 0.5) * amount);
}

// A river stone's own colour, and which way it faces.
vec3 riverstone(vec3 p, int i, vec3 q, out vec3 normal) {
  normal = vec3(0.0);
  for (int n = 0; n < 4; n++) {
    vec3 e = vec3(((n + 3) >> 1) & 1, (n >> 1) & 1, n & 1) * 2.0 - 1.0;
    normal += e * pebble(p + e * 0.006, i);
  }
  normal = normalize(normal + 1e-6);
  vec3 slate = stone * vec3(0.31, 0.34, 0.38);
  vec3 face = mix(stone * 1.08, slate, DARK[i]);
  face *= 0.86 + 0.28 * noise(q * 1.7);
  face *= 0.8 + 0.4 * noise(q * 58.0);
  // Freckles: dark on the pale stones, pale on the dark.
  float freckle = smoothstep(0.68, 0.8, noise(q * 25.0));
  face = mix(face, mix(slate * 1.3, stone * 0.8, DARK[i]), freckle * 0.45);
  if (DARK[i] > 0.4) {
    // A quartz vein or two.
    float bend = q.x * 0.42 + q.z + (noise(q * 1.6) - 0.5) * 0.5;
    float vein = abs(fract(bend * 0.9) - 0.5);
    face = mix(face, stone * 1.12, smoothstep(0.034, 0.014, vein) * 0.85);
  } else {
    float bed = noise(vec2(q.z * 8.0 + noise(q * 1.1) * 2.2, float(i)));
    face = mix(face, mix(stone, brand[1], 0.45) * 0.86, smoothstep(0.55, 0.85, bed) * 0.4);
  }
  return face;
}

// Everything below is called from one place only: browsers copy a function into
// every call, and copies made this take many times longer to start.
vec3 look(vec2 spot) {
  vec2 pixel = vec2(spot.x, size.y - spot.y);
  vec2 dir = vec2(pixel.x - size.x * 0.5, horizon * size.y - pixel.y) / size.y * view;
  vec3 ray = gaze * vec3(dir.x, 1.0, dir.y);
  float reach = dot(ray, ray);
  float burning = max(smoothstep(0.15, 0.85, lit.y), touch);

  // The red stone. After dark it is the sun, and from within it is all there is.
  vec3 toBall = ball.xyz - eye;
  float nearest = dot(toBall, ray) / reach;
  float gap = length(toBall - ray * nearest);
  if (dot(toBall, toBall) < ball.w * ball.w) return brand[2];
  float ballAt = gap < ball.w && nearest > 0.0
    ? nearest - sqrt((ball.w * ball.w - gap * gap) / reach) : 1e6;

  float hit = 1e6;
  int which = -1;
  for (int i = 0; i < 5; i++) {
    // Where the ray passes a slightly larger ellipsoid, then the stone in it.
    vec3 room = SIZES[i] + 0.1;
    vec3 o = turns[i] * (eye - places[i]) / room, d = turns[i] * ray / room;
    float a = dot(d, d), b = dot(o, d), h = b * b - a * (dot(o, o) - 1.0);
    if (h < 0.0) continue;
    h = sqrt(h);
    float t = max((-b - h) / a, 0.0), end = min((h - b) / a, hit);
    for (int n = 0; n < 40; n++) {
      if (t > end) break;
      float gap = pebble(eye + ray * t, i);
      if (gap < 0.003) { hit = t; which = i; break; }
      t += max(gap * 0.8, 0.004) / sqrt(reach);
    }
  }
  float floorAt = ray.z < 0.0 ? eye.z / -ray.z : 1e6;
  float first = min(min(hit, ballAt), floorAt);

  // The loose stone.
  vec3 toLoose = loose.xyz - eye;
  float looseNear = dot(toLoose, ray) / reach;
  float looseGap = length(toLoose - ray * looseNear);
  float looseAt = looseGap < loose.w && looseNear > 0.0
    ? looseNear - sqrt((loose.w * loose.w - looseGap * looseGap) / reach) : 1e6;
  if (looseAt < 0.0) looseAt = 1e6;
  first = min(first, looseAt);

  // The person: seen flat against the light, always from the front.
  vec2 facing = normalize(gaze[1].xy);
  vec2 stand = who.xy - eye.xy;
  float ahead = dot(stand, facing);
  float standAt = ahead / max(dot(ray.xy, facing), 1e-3);
  if (ahead > 0.4 && standAt < min(min(min(hit, ballAt), looseAt) + 0.12, floorAt + 0.4)) {
    vec3 p = eye + ray * standAt;
    vec2 at = vec2(dot(p.xy - who.xy, vec2(facing.y, -facing.x)), p.z - who.z) / TALL;
    float soft = view / size.y * standAt / TALL;
    float swing = who.w * 0.13 * clamp((0.45 - at.y) / 0.45, 0.0, 1.0);
    float body = length(vec2(at.x, at.y - clamp(at.y, 0.42, 0.72))) - mix(0.09, 0.115, smoothstep(0.4, 0.7, at.y));
    float left = length(vec2(at.x + 0.05 + swing, at.y - clamp(at.y, 0.03 + max(swing, 0.0) * 0.5, 0.45))) - 0.042;
    float right = length(vec2(at.x - 0.05 + swing, at.y - clamp(at.y, 0.03 + max(-swing, 0.0) * 0.5, 0.45))) - 0.042;
    float head = length(at - vec2(0.0, 0.93)) - 0.078;
    // Arms: along the body, or up on the stone, one after the other.
    vec2 arm = vec2(abs(at.x) - 0.1, at.y - 0.72);
    float raise = sign(at.x) * who.w * 0.1;
    vec2 hand = mix(vec2(0.05 + 0.3 * abs(swing), -0.3), vec2(0.1, 0.3 + raise), climb);
    float limb = length(arm - hand * clamp(dot(arm, hand) / dot(hand, hand), 0.0, 1.0)) - 0.03;
    if (min(min(min(body, left), min(right, limb)), head) < soft * 0.5) {
      // A red jacket, so he shows on the dark stones too.
      float jacket = smoothstep(0.4, 0.43, at.y) * smoothstep(0.86, 0.83, at.y)
        * step(min(body, limb), soft * 0.5);
      vec3 cloth = mix(shade * 0.55, brand[2] * mix(0.82, 0.6, lit.y), jacket);
      return mix(cloth, brand[2], max(lit.y, touch) * 0.35 * smoothstep(-0.02, 0.1, at.x));
    }
  }

  vec3 colour;
  if (first > 1e5) colour = sky(pixel, ray);
  else if (first == floorAt) colour = ground(eye + ray * floorAt, floorAt);
  else if (first == ballAt && burning >= 1.0) return brand[2];
  else {
    vec3 p = eye + ray * first;
    int stoneIs = first == ballAt ? 5 : first == looseAt ? 6 : which;
    vec3 normal, q, face;
    if (stoneIs < 5) {
      q = turns[stoneIs] * (p - places[stoneIs]) + float(stoneIs) * 3.0;
      face = riverstone(p, stoneIs, q, normal);
    } else {
      vec4 orb = stoneIs == 5 ? ball : loose;
      normal = (p - orb.xyz) / orb.w;
      q = normal * (stoneIs == 5 ? 0.6 : 0.3);
      face = (stoneIs == 5 ? brand[2] : stone * 0.82)
        * (0.84 + 0.2 * noise(q * 58.0) + 0.14 * noise(q * 3.0));
    }
    colour = shadeStone(p, grainy(normal, q, 0.32), face, ray, stoneIs);
    if (stoneIs == 5) return mix(colour, brand[2], burning);
  }
  // Its light hangs in the air.
  if (burning > 0.0 && nearest > 0.0) {
    float halo = exp(-max(gap - ball.w, 0.0) * 1.5 / ball.w) * burning;
    colour = mix(colour, brand[2], halo * (first < nearest ? 0.25 : 0.6));
  }
  return colour;
}

void main() {
  vec3 colour = vec3(0.0);
  for (int n = 0; n < samples; n++) {
    vec2 off = samples == 1 ? vec2(0.0)
      : vec2(n < 2 ? -0.125 : 0.125, n < 2 ? -0.375 : 0.375);
    if (samples > 1 && (n & 1) == 1) off = vec2(-off.y, off.x);
    colour += look(gl_FragCoord.xy + off);
  }
  colour /= float(samples);
  colour += (random(gl_FragCoord.xy) - 0.5) / 160.0;
  shown = vec4(colour, 1.0);
}`;

export interface Day {
  // How much the screen's height takes in, for something one step away.
  view: number;
  // Where the eye stands (across, back and up) and its right, ahead and up.
  eye: readonly number[];
  gaze: readonly number[];
  // Sideways and back, for each step up towards the sun.
  beam: readonly [number, number];
  // The sun's centre and radius, in CSS pixels.
  sun: readonly [number, number, number];
  // How far the shadow has turned into the X, and into the S.
  word: readonly [number, number];
  places: readonly number[];
  turns: readonly number[];
  ball: readonly [number, number, number, number];
  light: number;
  stars: number;
  ember: number;
  haze: number;
  colours: Record<Tint, readonly number[]>;
  // Cream, soft orange, accent.
  brand: readonly number[];
  // The person's feet and the swing of the legs; hanging on (1) or walking (0).
  who: readonly [number, number, number, number];
  climb: number;
  touch: number;
  loose: readonly [number, number, number, number];
  // The stones lie on each other, and don't drift.
  settled: boolean;
}
export type Tint = 'skyHigh' | 'skyLow' | 'sand' | 'shade' | 'stone' | 'ember';

export interface DayRenderer {
  resize(width: number, height: number, ratio: number): void;
  // Four looks per pixel when fine: for a picture that stays.
  draw(day: Day, fine: boolean): void;
  // Something new pressed into the sand; null smooths all of it.
  press(patch: Patch | null): void;
  destroy(): void;
}

export async function createDayRenderer(
  canvas: HTMLCanvasElement,
  letters: StoneLetters,
): Promise<DayRenderer | null> {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;
  // Without a graphics chip the first frame would freeze the page for seconds.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const chip = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
  if (/swiftshader|llvmpipe|softpipe|basic render/i.test(String(chip)))
    return null;
  const program = gl.createProgram();
  const shaders = (
    [
      [gl.VERTEX_SHADER, vertexSource],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ] as const
  ).map(([type, text]) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  // Let the driver compile off the main thread where it can.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  while (
    parallel &&
    !gl.isContextLost() &&
    !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
  )
    await new Promise((next) => setTimeout(next, 16));
  const destroy = () => {
    shaders.forEach((shader) => gl.deleteShader(shader));
    gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(shaders.map((s) => gl.getShaderInfoLog(s)).join('\n'));
    destroy();
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RG16F,
    letters.width,
    letters.height,
    0,
    gl.RG,
    gl.FLOAT,
    letters.data,
  );
  const smooth = () => {
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, name, value);
  };
  smooth();
  // The sand's memory: one texel until somebody walks on it.
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  smooth();
  let walkedOn = true;
  const sheet = (size: number) =>
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R8,
      size,
      size,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      null,
    );
  const press = (patch: Patch | null) => {
    if (walkedOn !== (patch !== null)) sheet(patch ? PRINTS : 1);
    walkedOn = patch !== null;
    if (!patch) return;
    const { x, y, size, data } = patch;
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      x,
      y,
      size,
      size,
      gl.RED,
      gl.UNSIGNED_BYTE,
      data,
    );
  };
  press(null);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const spots = {
    size: at('size'),
    view: at('view'),
    eye: at('eye'),
    gaze: at('gaze'),
    beam: at('beam'),
    sun: at('sun'),
    lit: at('lit'),
    word: at('word'),
    places: at('places'),
    turns: at('turns'),
    ball: at('ball'),
    who: at('who'),
    climb: at('climb'),
    touch: at('touch'),
    loose: at('loose'),
    samples: at('samples'),
    brand: at('brand'),
  };
  gl.uniform1f(at('horizon'), HORIZON);
  gl.uniform1i(at('trail'), 1);
  const tints = {} as Record<Tint, WebGLUniformLocation | null>;
  let ratio = 1;

  return {
    resize(width, height, next) {
      ratio = next;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(spots.size, canvas.width, canvas.height);
    },
    draw(day, fine) {
      gl.uniform1i(spots.samples, fine ? 4 : 1);
      gl.uniform1f(spots.view, day.view);
      gl.uniform3fv(spots.eye, day.eye);
      gl.uniformMatrix3fv(spots.gaze, false, day.gaze);
      gl.uniform2f(spots.word, ...day.word);
      gl.uniform3fv(spots.places, day.places);
      gl.uniformMatrix3fv(spots.turns, false, day.turns);
      gl.uniform4f(spots.ball, ...day.ball);
      gl.uniform4f(spots.who, ...day.who);
      gl.uniform1f(spots.climb, day.climb);
      gl.uniform1f(spots.touch, day.touch);
      gl.uniform4f(spots.loose, ...day.loose);
      gl.uniform2f(spots.beam, day.beam[0], day.beam[1]);
      gl.uniform3f(
        spots.sun,
        day.sun[0] * ratio,
        day.sun[1] * ratio,
        day.sun[2] * ratio,
      );
      gl.uniform4f(spots.lit, day.light, day.stars, day.ember, day.haze);
      gl.uniform3fv(spots.brand, day.brand);
      for (const [name, colour] of Object.entries(day.colours)) {
        const tint = name as Tint;
        tints[tint] ??= at(tint);
        gl.uniform3fv(tints[tint], colour);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    press,
    destroy,
  };
}
