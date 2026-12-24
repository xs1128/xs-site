import type { Scene } from './camera';
import type { Figure } from './figure';
import {
  compilePrograms,
  createBuffer,
  createMesh,
  createTarget,
  type Program,
  type Uniforms,
  type VertexSource,
} from './gl';
import {
  BUD_LAYOUT,
  LEAF_LAYOUT,
  WOOD_LAYOUT,
  type Mangrove,
} from './mangrove';
import { mix } from './math';
import { HORIZON, LEAF_SUN, ROOT_RADIUS, SAPLING_SCALE } from './measures';
import { SURFACE_LAYOUT, THREAD_LAYOUT } from './patches';
import type { Quality } from './quality';
import type { Raft } from './raft';
import type { Ripples } from './ripples';
import { SHADERS } from './shaders';
import { SCREEN_TRIANGLE, leafShape, paperBoat } from './shapes';

const MAX_DETAIL_RATIO = 2.5;
const MAX_DETAIL_PIXELS = 5.2e6;
const MAX_BACKDROP_PIXELS = 1.2e6;
const REFLECTION_SCALE = 0.75;
const MIRRORED_LEAF_SHARE = 0.5;
const MIRRORED_LEAF_SCALE = 1.35;

export interface Frame {
  scene: Scene;
  clock: number;
  ripples: Ripples;
  quality: Quality;
}

export interface DayRenderer {
  resize(width: number, height: number, quality: Quality): void;
  draw(frame: Frame): void;
}

export interface Contents {
  tree: Mangrove;
  raft: Raft;
  figure: Figure;
  leafScale: number;
}

export async function createDayRenderer(
  gl: WebGL2RenderingContext,
  { tree, raft, figure, leafScale }: Contents,
): Promise<DayRenderer> {
  const { canvas } = gl;
  const programs = await compilePrograms(gl, SHADERS);

  const mirror = createTarget(gl, { smoothEdges: true });
  const backdrop = createTarget(gl, { smoothEdges: false });
  const raftBuffer = createBuffer(gl, raft.leaves, gl.DYNAMIC_DRAW);
  const figureBuffer = createBuffer(gl, figure.surface, gl.DYNAMIC_DRAW);
  const screen = createBuffer(gl, SCREEN_TRIANGLE);
  const boat = paperBoat();

  const fullScreenMesh = (program: Program) =>
    createMesh(gl, program, [{ buffer: screen, layout: [['corner', 2]] }], {
      count: 3,
    });
  const leafMesh = (
    program: Program,
    rows: number[],
    instances: VertexSource[],
  ) => {
    const { corners, faces } = leafShape(rows);
    return createMesh(
      gl,
      program,
      [
        { buffer: createBuffer(gl, corners), layout: [['shape', 2]] },
        ...instances.map((source) => ({ ...source, perInstance: true })),
      ],
      { count: faces.length, indices: createBuffer(gl, faces) },
    );
  };
  const treeLeaves = [
    { buffer: createBuffer(gl, tree.leaves), layout: LEAF_LAYOUT },
    { buffer: createBuffer(gl, tree.buds), layout: BUD_LAYOUT },
  ];
  const meshes = {
    backdrop: fullScreenMesh(programs.backdrop),
    paste: fullScreenMesh(programs.paste),
    leafSun: fullScreenMesh(programs.leafSun),
    wood: createMesh(
      gl,
      programs.wood,
      [{ buffer: createBuffer(gl, tree.wood), layout: WOOD_LAYOUT }],
      { count: tree.faces.length, indices: createBuffer(gl, tree.faces) },
    ),
    leaves: leafMesh(programs.leaf, [0.2, 0.5, 0.82], treeLeaves),
    mirroredLeaves: leafMesh(programs.leaf, [0.26, 0.76], treeLeaves),
    raft: leafMesh(
      programs.raft,
      [0.12, 0.3, 0.55, 0.8, 0.94],
      [
        { buffer: raftBuffer, layout: [['spot', 4]] },
        { buffer: createBuffer(gl, raft.luck), layout: [['luck', 2]] },
      ],
    ),
    boat: createMesh(
      gl,
      programs.boat,
      [{ buffer: createBuffer(gl, boat), layout: [['paper', 3]] }],
      { count: boat.length / 3 },
    ),
    person: createMesh(
      gl,
      programs.person,
      [
        { buffer: figureBuffer, layout: SURFACE_LAYOUT },
        { buffer: createBuffer(gl, figure.threads), layout: THREAD_LAYOUT },
      ],
      {
        count: figure.faces.length,
        indices: createBuffer(gl, figure.faces),
      },
    ),
  };
  const leafCount = tree.buds.length / 2;
  const raftCount = raft.luck.length / 2;

  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
  gl.depthFunc(gl.LEQUAL);

  const drawThings = (shared: Uniforms, view: Uniforms, scene: Scene) => {
    programs.boat.use(shared, view);
    meshes.boat.draw();
    programs.person.use(shared, view);
    meshes.person.draw();
    if (scene.flight === 0) return;
    gl.disable(gl.DEPTH_TEST);
    programs.leafSun.use(shared, view);
    meshes.leafSun.draw();
  };

  const drawReflection = (shared: Uniforms, scene: Scene, leaves: number) => {
    const view = { flip: -1, resolution: [mirror.width, mirror.height] };
    mirror.bind();
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, null);
    programs.backdrop.use(shared, view);
    meshes.backdrop.draw();
    gl.enable(gl.DEPTH_TEST);
    programs.wood.use(shared, view);
    meshes.wood.draw();
    programs.leaf.use(shared, view, {
      leafScale: leafScale * MIRRORED_LEAF_SCALE,
    });
    meshes.mirroredLeaves.draw(Math.round(leaves * MIRRORED_LEAF_SHARE));
    drawThings(shared, view, scene);
    return mirror.resolve();
  };

  const drawBackdrop = (shared: Uniforms, reflection: WebGLTexture) => {
    backdrop.bind();
    gl.disable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, reflection);
    programs.backdrop.use(shared, {
      flip: 1,
      resolution: [backdrop.width, backdrop.height],
    });
    meshes.backdrop.draw();
    return backdrop.resolve();
  };

  const drawForeground = (
    shared: Uniforms,
    scene: Scene,
    leaves: number,
    behind: WebGLTexture,
  ) => {
    const view = { flip: 1, resolution: [canvas.width, canvas.height] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, behind);
    programs.paste.use(shared, view);
    meshes.paste.draw();
    gl.enable(gl.DEPTH_TEST);
    programs.wood.use(shared, view);
    meshes.wood.draw();
    programs.leaf.use(shared, view);
    meshes.leaves.draw(leaves);
    if (scene.flight < 1) {
      gl.depthMask(false);
      programs.raft.use(shared, view, { shadow: 1 });
      meshes.raft.draw(raftCount);
      gl.depthMask(true);
    }
    programs.raft.use(shared, view, { shadow: 0 });
    meshes.raft.draw(raftCount);
    drawThings(shared, view, scene);
  };

  const fillWithSun = ({ colours }: Scene) => {
    const [red, green, blue] = colours.accent;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(red, green, blue, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };

  return {
    resize(width, height, quality) {
      const area = width * height;
      const detail =
        quality.detail *
        Math.min(
          window.devicePixelRatio || 1,
          MAX_DETAIL_RATIO,
          Math.sqrt(MAX_DETAIL_PIXELS / area),
        );
      const soft = Math.min(
        detail,
        quality.backdrop *
          Math.min(1.25, Math.sqrt(MAX_BACKDROP_PIXELS / area)),
      );
      const scaled = (scale: number) =>
        [width, height].map((side) => Math.max(1, Math.round(side * scale)));
      [canvas.width, canvas.height] = scaled(detail);
      const [backdropWidth, backdropHeight] = scaled(soft);
      backdrop.resize(backdropWidth, backdropHeight);
      const [mirrorWidth, mirrorHeight] = scaled(soft * REFLECTION_SCALE);
      mirror.resize(mirrorWidth, mirrorHeight);
    },
    draw({ scene, clock, ripples, quality }) {
      if (isInsideLeafSun(scene)) return fillWithSun(scene);
      const { colours, ...light } = scene;
      const shared = {
        ...light,
        ...colours,
        clock,
        leafScale,
        horizon: HORIZON,
        rootRadius: ROOT_RADIUS * mix(SAPLING_SCALE, 1, scene.growth),
        ripples: ripples.data,
        rippleCount: ripples.count,
      };
      const leaves = Math.round(leafCount * quality.leaves);
      gl.bindBuffer(gl.ARRAY_BUFFER, raftBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, raft.leaves);
      gl.bindBuffer(gl.ARRAY_BUFFER, figureBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, figure.surface);
      const reflection = drawReflection(shared, scene, leaves);
      drawForeground(shared, scene, leaves, drawBackdrop(shared, reflection));
    },
  };
}

function isInsideLeafSun({ flight, eye }: Scene) {
  const { center, radius } = LEAF_SUN;
  const gap = Math.hypot(...eye.map((value, axis) => value - center[axis]));
  return flight >= 1 && gap < radius;
}
