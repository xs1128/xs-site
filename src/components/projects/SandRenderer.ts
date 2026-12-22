import { LOOSE, STILL, type SandGrid } from './sand-grid';
import { ACROSS, getLetterFields } from './sand-mark';

// One pass over a grid of points. The raked lines are drawn per pixel; each point
// adds how the loose sand lies there.
const vertexSource = `
attribute vec2 spot;
attribute vec3 flow;
attribute vec4 lie;
attribute float turned;
uniform vec2 size;
varying vec2 at;
varying vec3 parted;
varying vec4 loose;
varying float turns;
void main() {
  at = spot;
  parted = flow;
  loose = lie;
  turns = turned;
  gl_Position = vec4(spot / size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

const fragmentSource = `
precision highp float;
varying vec2 at;
varying vec3 parted;
varying vec4 loose; // height, how far the raking is wiped out, two slopes
varying float turns;
uniform vec2 size;
uniform vec3 letters[2]; // centre, scale
uniform vec3 areas[2]; // the textures' width, height and texel, unscaled
uniform sampler2D faces[2];
uniform sampler2D shades[2];
uniform vec3 sand;
uniform vec3 ember;
uniform float gap;
uniform float pixel;

const vec3 LIGHT = vec3(-0.5, -0.62, 0.605);
const vec3 WARM = vec3(1.0, 0.93, 0.84);
// Across the rake lines, and along them.
const vec2 ACROSS = vec2(${ACROSS});

// Lower relief behind the text: the left on wide screens, all but a band in
// the middle on phones.
float relief() {
  if (size.x > 640.0) return mix(0.34, 1.0, smoothstep(0.34, 0.66, at.x / size.x));
  return mix(0.34, 1.0, smoothstep(130.0, 75.0, abs(at.y - size.y * 0.47)));
}

// Three random numbers for a cell, without sin(): phones lose its digits.
vec3 random(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.103, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yzz) * p.zyx);
}

vec2 clumps(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(random(cell).xy, random(cell + vec2(1.0, 0.0)).xy, f.x),
    mix(random(cell + vec2(0.0, 1.0)).xy, random(cell + 1.0).xy, f.x), f.y) - 0.5;
}

// The nearest grain: which way it faces, how pale it is, and how close.
vec4 grain(vec2 p, float seedling) {
  vec2 cell = floor(p);
  vec4 found = vec4(0.0);
  float nearest = 9.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 there = cell + vec2(float(x), float(y));
      vec3 seed = random(there + seedling);
      vec2 off = there + seed.xy - p;
      float away = dot(off, off);
      if (away < nearest) {
        nearest = away;
        found = vec4((random(there + seedling + 71.0).xy - 0.5) * 1.4 - off * 0.9, seed.z, away);
      }
    }
  return found;
}

// A letter's shadow and glow on what lies under it, then the letter.
void place(vec3 letter, vec3 area, sampler2D face, sampler2D shade, inout vec3 color) {
  vec2 spot = (at - letter.xy) / (area.xy * letter.z) + 0.5;
  if (spot.x < 0.0 || spot.y < 0.0 || spot.x > 1.0 || spot.y > 1.0) return;
  vec3 thrown = texture2D(shade, spot).rgb;
  color *= 1.0 - 0.88 * smoothstep(0.05, 0.85, thrown.r);
  color *= 1.0 - 0.6 * smoothstep(0.0, 0.6, thrown.g);
  color += ember * 0.08 * thrown.b;

  vec4 top = texture2D(face, spot);
  float inside = clamp((top.b - 0.5) * 3.0 * area.z * letter.z / pixel + 0.5, 0.0, 1.0);
  if (inside <= 0.0) return;
  vec2 b = (top.rg * 255.0 - 128.0) / 127.0;
  // Matte, like unglazed clay: no highlight, soft shade, a little tooth.
  vec2 tooth = random(floor((at - letter.xy) / pixel) + 512.0).xy - 0.5;
  vec3 m = normalize(vec3(b + 0.09 * tooth, sqrt(max(1.0 - dot(b, b), 0.0))));
  float soft = 0.5 + 0.5 * dot(m, LIGHT);
  vec3 skin = ember * mix(vec3(0.13, 0.11, 0.14), WARM * 1.12, soft * soft);
  color = mix(color, skin, inside);
}

void main() {
  // The rake's path: long, slightly wavy lines.
  float wave = at.x * 0.0052 + at.y * 0.0021;
  float line = dot(at, ACROSS) + 17.0 * sin(wave) + 6.0 * sin(at.x * 0.0127 + 1.3);
  vec2 g = ACROSS + 17.0 * cos(wave) * vec2(0.0052, 0.0021) +
    vec2(6.0 * 0.0127 * cos(at.x * 0.0127 + 1.3), 0.0);
  // The rake leaves crumbs, so no edge is quite straight.
  vec2 crumbs = clumps(at / 5.0) + 0.6 * clumps(at / 2.3);
  line += 1.7 * crumbs.x;
  // The lines part around the letters.
  line += parted.x;
  g += parted.yz;

  float steep = length(g);
  float t = fract(line / gap);
  float edge = min(t, 1.0 - t);
  float soft = clamp(steep * pixel / gap * 1.6, 0.05, 0.5);
  float height = relief() * (1.0 - loose.y) * smoothstep(0.05, 0.4, steep) *
    smoothstep(0.75, 0.25, steep * pixel / gap);
  float tilt = cos(3.14159 * t) * smoothstep(0.0, soft + 0.12, edge);
  // Grains never stretch. Where sand was moved, other grains came to the top.
  vec4 speck = grain(mat2(0.83, 0.56, -0.56, 0.83) * at / 2.0, 37.0 * mod(floor(turns), 64.0));
  // Calmer behind the text, like the ridges.
  float rough = mix(0.55, 1.0, relief());
  vec2 slant = -tilt * 0.85 * height * g / max(steep, 0.001) +
    rough * (0.42 * speck.xy + (0.3 + 0.5 * loose.y) * crumbs) - loose.zw;
  vec3 n = normalize(vec3(slant, 1.0));

  float lit = max(dot(n, LIGHT), 0.0) / LIGHT.z;
  float groove = mix(1.0, smoothstep(-0.12, 0.34, edge), 0.5 * height);
  vec3 color = sand * (0.28 + 0.78 * lit * lit) * groove *
    clamp(1.0 + 0.03 * loose.x, 0.55, 1.2);
  // Mixed grains: mostly charcoal, some pale, a few that catch the light.
  color *= 1.0 + rough * (0.75 * (speck.z - 0.5) - 0.5 * speck.w);
  color += WARM * rough * 0.05 * smoothstep(0.93, 1.0, speck.z) * lit;
  color += WARM * rough * 0.3 * step(0.988, speck.z) * smoothstep(1.0, 1.5, lit);

  place(letters[0], areas[0], faces[0], shades[0], color);
  place(letters[1], areas[1], faces[1], shades[1], color);
  gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
}`;

const linear = (hex: string) =>
  [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

export function createSandRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, vertexSource] as const,
    [gl.FRAGMENT_SHADER, fragmentSource] as const,
  ].map(([type, source]) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  ['spot', 'flow', 'lie', 'turned'].forEach((name, i) =>
    gl.bindAttribLocation(program, i, name),
  );
  gl.linkProgram(program);
  const still = gl.createBuffer();
  const loose = gl.createBuffer();
  const triangles = gl.createBuffer();
  const textures: WebGLTexture[] = [];
  const dispose = () => {
    textures.forEach((texture) => gl.deleteTexture(texture));
    gl.deleteBuffer(still);
    gl.deleteBuffer(loose);
    gl.deleteBuffer(triangles);
    shaders.forEach((shader) => gl.deleteShader(shader));
    gl.deleteProgram(program);
  };
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose();
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
  (
    [
      [still, 2, 0, STILL],
      [still, 3, 2, STILL],
      [loose, 4, 0, LOOSE],
      [loose, 1, 4, LOOSE],
    ] as const
  ).forEach(([buffer, count, offset, stride], i) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, count, gl.FLOAT, false, stride * 4, offset * 4);
  });
  const [size, letters, gap, pixel, sand, ember] = [
    'size',
    'letters',
    'gap',
    'pixel',
    'sand',
    'ember',
  ].map((name) => gl.getUniformLocation(program, name));
  const palette = getComputedStyle(canvas);
  const brand = (name: string) => linear(palette.getPropertyValue(name).trim());
  gl.uniform3fv(sand, brand('--color-about-bg'));
  gl.uniform3fv(ember, brand('--color-accent'));
  const surfaces = getLetterFields().map((field) => field.surface);
  surfaces
    .flatMap(({ face, shade, columns, rows }) => [
      { pixels: face, columns, rows },
      { pixels: shade, columns, rows },
    ])
    .forEach(({ pixels, columns, rows }, i) => {
      textures.push(gl.createTexture());
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        columns,
        rows,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      for (const zoom of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, zoom, gl.LINEAR);
    });
  gl.uniform1iv(gl.getUniformLocation(program, 'faces'), [0, 2]);
  gl.uniform1iv(gl.getUniformLocation(program, 'shades'), [1, 3]);
  gl.uniform3fv(
    gl.getUniformLocation(program, 'areas'),
    surfaces.flatMap(({ width, height, texel }) => [width, height, texel]),
  );
  let count = 0;

  return {
    resize(width: number, height: number, grid: SandGrid) {
      const ratio = Math.min(
        window.devicePixelRatio || 1,
        2,
        Math.sqrt(3_600_000 / (width * height)),
      );
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(size, width, height);
      gl.uniform1f(pixel, 1 / ratio);
      gl.uniform1f(gap, width > 640 ? 23 : 18);
      const indices: number[] = [];
      for (let y = 0; y < grid.rows - 1; y++)
        for (let x = 0; x < grid.columns - 1; x++) {
          const a = y * grid.columns + x;
          const b = a + grid.columns;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      count = indices.length;
      gl.bindBuffer(gl.ARRAY_BUFFER, still);
      gl.bufferData(gl.ARRAY_BUFFER, grid.still, gl.STATIC_DRAW);
      gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(indices),
        gl.STATIC_DRAW,
      );
    },
    draw(grid: SandGrid, places: { x: number; y: number }[], scale: number) {
      gl.uniform3fv(
        letters,
        places.flatMap(({ x, y }) => [x, y, scale]),
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, loose);
      gl.bufferData(gl.ARRAY_BUFFER, grid.loose, gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    },
    dispose,
  };
}
