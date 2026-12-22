/* The shot shared by the loading skeleton (DOM) and the scene (WebGL). Both must
   agree, or the cube jumps when one replaces the other. No three.js here. */
export const CAMERA_FOV = 50;
export const PLANET_RADIUS = 0.135;
/** Direction of the planet: 19 degrees up, 29 to the right. */
export const PLANET_DIR: [number, number, number] = [0.4584, 0.3256, -0.827];

/* The paper theatre: the picture shown while loading, cut from flat colours. */
export const PAPER = {
  sky: '#f2e9d8',
  halo: ['#f3dcc0', '#f1cba6'],
  sun: '#e5532c',
  planet: '#c08d8b',
  stripe: '#e3b9a4',
  ring: '#6f4a52',
  edge: '#fbf3e4',
} as const;
/** Direction of the paper sun: 6 degrees up, 20 to the left. */
export const PAPER_SUN: [number, number, number] = [-0.3401, 0.1045, -0.9345];
export const PAPER_SUN_RADIUS = 0.2;
export const PAPER_HALOS = [0.36, 0.27];
/** Sheets of paper sea, far to near: colour, and the z where each one starts. */
export const PAPER_SEA: { color: string; from: number }[] = [
  { color: '#efcda8', from: -Infinity },
  { color: '#eaae80', from: -60 },
  { color: '#e08a5c', from: -34 },
  { color: '#cc6547', from: -21 },
  { color: '#a04f4b', from: -13.5 },
  { color: '#754853', from: -8.5 },
  { color: '#514656', from: -5.2 },
  { color: '#3a3e4b', from: -3 },
  { color: '#282d35', from: -1.5 },
];

/** The cube's awake face on a 100 by 100 side: x, y, radius x, radius y. */
export const FACE_PARTS: [number, number, number, number][] = [
  [33, 46, 7, 7],
  [67, 46, 7, 7],
  [50, 63, 4, 5],
];

/** Radians per second. The cube's angle is always `performance.now()` times this. */
export const CUBE_TURN = 0.18;
export const cubeAngle = () => (performance.now() / 1000) * CUBE_TURN;

export const cameraDistance = (isMobile: boolean, isRich: boolean) =>
  isRich ? (isMobile ? 6 : 5.4) : isMobile ? 5 : 4;

/** The intro starts this close and pulls back to 1. */
const START_ZOOM = 1.15;
/** The skeleton is always framed for the rich scene, so the plain one matches it. */
export const startZoom = (isMobile: boolean, isRich: boolean) =>
  (START_ZOOM * cameraDistance(isMobile, isRich)) /
  cameraDistance(isMobile, true);
