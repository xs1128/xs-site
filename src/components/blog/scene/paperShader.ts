import {
  PAPER,
  PAPER_HALOS,
  PAPER_SEA,
  PAPER_SUN,
  PAPER_SUN_RADIUS,
} from './stage';

/* three's ACES curve, undone. Paper colours must come out of tone mapping exactly
   as the skeleton shows them. */
const EXPOSURE = 0.62 / 0.6;
type Triple = [number, number, number];
const FROM_OUTPUT: Triple[] = [
  [0.64304, 0.31119, 0.04578],
  [0.05927, 0.93144, 0.00929],
  [0.00596, 0.06393, 0.93012],
];
const FROM_INPUT: Triple[] = [
  [1.76474, -0.67578, -0.08896],
  [-0.14703, 1.16025, -0.01322],
  [-0.03634, -0.16244, 1.19878],
];
const apply = (rows: Triple[], v: number[]) =>
  rows.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);

export function paper(hex: string): string {
  const linear = [1, 3, 5].map((at) => {
    const s = parseInt(hex.slice(at, at + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const curved = apply(FROM_OUTPUT, linear).map((y) => {
    const a = 1 - 0.983729 * y;
    const b = 0.0245786 - 0.432951 * y;
    const c = -0.000090537 - 0.238081 * y;
    return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  });
  const color = apply(FROM_INPUT, curved).map((v) => Math.max(0, v) / EXPOSURE);
  return `vec3(${color.map((v) => v.toFixed(5)).join(', ')})`;
}

const [farSheet, ...sheets] = PAPER_SEA;
const SUN = `vec3(${PAPER_SUN.join(', ')})`;

/* Needs SKY_COMMON for noise3, discSpace and uPlanetDir. */
export const PAPER_GLSL = /* glsl */ `
float grain(vec2 pixel) {
  return 0.965 + 0.07 * texelFetch(uNoise, ivec2(pixel) & 255, 0).x;
}

/* Wet paint creeping over paper: soaked paper just ahead of it, and the dark
   rim where pigment gathers. ahead is below zero where paint has arrived. */
vec3 paint(vec3 dry, vec3 scene, float ahead) {
  dry *= 1.0 - 0.2 * smoothstep(0.4, 0.0, ahead);
  vec3 wet = scene * (1.0 - 0.5 * exp(-ahead * ahead * 260.0));
  return mix(dry, wet, smoothstep(0.02, -0.03, ahead));
}

vec3 paperSea(vec2 rest) {
  float z = rest.y;
  float w = max(fwidth(z), 1e-4);
  vec3 col = ${paper(farSheet.color)};
  float cut = 0.0;
  ${sheets
    .map(
      ({ color, from }) => `{
    float d = (z - (${from.toFixed(2)})) / w;
    col = mix(col, ${paper(color)}, clamp(d + 0.5, 0.0, 1.0));
    cut = max(cut, 1.0 - smoothstep(0.4, 1.2, abs(d)));
  }`,
    )
    .join('\n  ')}
  return mix(col, ${paper(PAPER.edge)}, cut * 0.5 * smoothstep(1.2, 0.2, w)) * grain(gl_FragCoord.xy);
}

vec3 paperSky(vec3 rd) {
  float away = acos(clamp(dot(rd, normalize(${SUN})), -1.0, 1.0));
  float w = max(fwidth(away), 1e-4);
  vec3 col = ${paper(PAPER.sky)};
  col = mix(col, ${paper(PAPER.halo[0])}, smoothstep(w, -w, away - ${PAPER_HALOS[0]}));
  col = mix(col, ${paper(PAPER.halo[1])}, smoothstep(w, -w, away - ${PAPER_HALOS[1]}));
  col = mix(col, ${paper(PAPER.sun)}, smoothstep(w, -w, away - ${PAPER_SUN_RADIUS}));

  vec3 q = discSpace(rd, uPlanetDir, PLANET_RADIUS);
  if (q.z > 0.0) {
    vec2 p = vec2(0.9135 * q.x + 0.4067 * q.y, 0.9135 * q.y - 0.4067 * q.x);
    float r = length(p);
    float e = max(fwidth(r), 1e-4);
    float stripe = smoothstep(e, -e, abs(p.y - 0.42) - 0.09) + smoothstep(e, -e, abs(p.y + 0.38) - 0.14);
    vec3 body = mix(${paper(PAPER.planet)}, ${paper(PAPER.stripe)}, stripe);
    float disc = smoothstep(e, -e, r - 1.0);
    col = mix(col, body, disc);
    float ring = length(vec2(p.x, p.y / 0.24));
    float t = max(fwidth(ring), 1e-4);
    float band = smoothstep(t, -t, abs(ring - 1.85) - 0.2);
    col = mix(col, ${paper(PAPER.ring)}, band * max(1.0 - disc, step(p.y, 0.0)));
  }
  return col * grain(gl_FragCoord.xy);
}
`;
