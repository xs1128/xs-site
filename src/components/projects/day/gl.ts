export type UniformValue = number | readonly number[] | Float32Array;
export type Uniforms = Readonly<Record<string, UniformValue>>;
export type Layout = readonly (readonly [name: string, size: number])[];

export interface Program {
  use(...sets: Uniforms[]): void;
  locate(attribute: string): number;
}

export interface VertexSource {
  buffer: WebGLBuffer;
  layout: Layout;
  perInstance?: boolean;
}

export interface Mesh {
  draw(instances?: number): void;
}

export interface Target {
  readonly width: number;
  readonly height: number;
  resize(width: number, height: number): void;
  bind(): void;
  resolve(): WebGLTexture;
}

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 16));

function linkProgram(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

function describeFailure(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const logs = (gl.getAttachedShaders(program) ?? []).map((shader) =>
    gl.getShaderInfoLog(shader),
  );
  return [gl.getProgramInfoLog(program), ...logs].filter(Boolean).join('\n');
}

function wrapProgram(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
): Program {
  type Setter = (value: Iterable<number>) => void;
  const setterFor = (at: WebGLUniformLocation | null, type: number): Setter => {
    switch (type) {
      case gl.FLOAT:
        return (value) => gl.uniform1fv(at, value);
      case gl.FLOAT_VEC2:
        return (value) => gl.uniform2fv(at, value);
      case gl.FLOAT_VEC3:
        return (value) => gl.uniform3fv(at, value);
      case gl.FLOAT_VEC4:
        return (value) => gl.uniform4fv(at, value);
      case gl.FLOAT_MAT3:
        return (value) => gl.uniformMatrix3fv(at, false, value);
      default:
        return (value) => gl.uniform1iv(at, value);
    }
  };
  const setters = new Map<string, Setter>();
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const { name, type } = gl.getActiveUniform(program, i)!;
    setters.set(
      name.replace('[0]', ''),
      setterFor(gl.getUniformLocation(program, name), type),
    );
  }
  return {
    use(...sets) {
      gl.useProgram(program);
      for (const set of sets)
        for (const name in set) {
          const value = set[name];
          setters.get(name)?.(typeof value === 'number' ? [value] : value);
        }
    },
    locate: (attribute) => gl.getAttribLocation(program, attribute),
  };
}

export async function compilePrograms<Name extends string>(
  gl: WebGL2RenderingContext,
  sources: Record<Name, { vertex: string; fragment: string }>,
): Promise<Record<Name, Program>> {
  const names = Object.keys(sources) as Name[];
  const linked = names.map((name) =>
    linkProgram(gl, sources[name].vertex, sources[name].fragment),
  );
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const isPending = (program: WebGLProgram) =>
    parallel &&
    !gl.isContextLost() &&
    !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
  while (linked.some(isPending)) await nextTask();
  return Object.fromEntries(
    linked.map((program, i) => {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(`${names[i]}: ${describeFailure(gl, program)}`);
      return [names[i], wrapProgram(gl, program)];
    }),
  ) as Record<Name, Program>;
}

export function createBuffer(
  gl: WebGL2RenderingContext,
  data: Float32Array | Uint32Array,
  usage: number = gl.STATIC_DRAW,
) {
  const target =
    data instanceof Uint32Array ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER;
  const buffer = gl.createBuffer();
  gl.bindVertexArray(null);
  gl.bindBuffer(target, buffer);
  gl.bufferData(target, data, usage);
  return buffer;
}

export function createMesh(
  gl: WebGL2RenderingContext,
  program: Program,
  sources: readonly VertexSource[],
  { count, indices }: { count: number; indices?: WebGLBuffer },
): Mesh {
  const vertexArray = gl.createVertexArray();
  gl.bindVertexArray(vertexArray);
  for (const { buffer, layout, perInstance } of sources) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = layout.reduce((sum, [, size]) => sum + size, 0) * 4;
    let offset = 0;
    for (const [name, size] of layout) {
      const location = program.locate(name);
      if (location >= 0) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
        gl.vertexAttribDivisor(location, perInstance ? 1 : 0);
      }
      offset += size * 4;
    }
  }
  if (indices) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bindVertexArray(null);
  return {
    draw(instances = 1) {
      gl.bindVertexArray(vertexArray);
      if (indices)
        gl.drawElementsInstanced(
          gl.TRIANGLES,
          count,
          gl.UNSIGNED_INT,
          0,
          instances,
        );
      else gl.drawArrays(gl.TRIANGLES, 0, count);
    },
  };
}

function createColourTexture(gl: WebGL2RenderingContext) {
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  return texture;
}

export function createTarget(
  gl: WebGL2RenderingContext,
  { smoothEdges }: { smoothEdges: boolean },
): Target {
  const texture = createColourTexture(gl);
  const output = gl.createFramebuffer();
  const drawing = smoothEdges ? gl.createFramebuffer() : output;
  const colour = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  let [width, height] = [0, 0];

  const attach = (
    buffer: WebGLRenderbuffer,
    format: number,
    attachment: number,
  ) => {
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    gl.renderbufferStorageMultisample(
      gl.RENDERBUFFER,
      samples,
      format,
      width,
      height,
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      attachment,
      gl.RENDERBUFFER,
      buffer,
    );
  };

  return {
    get width() {
      return width;
    },
    get height() {
      return height;
    },
    resize(nextWidth, nextHeight) {
      if (nextWidth === width && nextHeight === height) return;
      [width, height] = [nextWidth, nextHeight];
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, output);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        texture,
        0,
      );
      if (!smoothEdges) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, drawing);
      attach(colour, gl.RGBA8, gl.COLOR_ATTACHMENT0);
      attach(depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    },
    bind() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, drawing);
      gl.viewport(0, 0, width, height);
    },
    resolve() {
      if (smoothEdges) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawing);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, output);
        gl.blitFramebuffer(
          ...[0, 0, width, height, 0, 0, width, height],
          gl.COLOR_BUFFER_BIT,
          gl.NEAREST,
        );
        gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [
          gl.COLOR_ATTACHMENT0,
          gl.DEPTH_ATTACHMENT,
        ]);
      }
      return texture;
    },
  };
}
