import { BOAT } from './measures';

type Corner = readonly [number, number, number];

export const SCREEN_TRIANGLE = new Float32Array([-1, -1, 3, -1, -1, 3]);
export const SQUARE = new Float32Array([
  -1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1,
]);

export function leafShape(rows: readonly number[]) {
  const corners = [0, 0, 0, 1];
  const faces: number[] = [];
  rows.forEach((along, row) => {
    corners.push(-1, along, 0, along, 1, along);
    const left = 2 + row * 3;
    const [middle, right] = [left + 1, left + 2];
    if (row === 0) faces.push(0, left, middle, 0, middle, right);
    else
      for (const a of [left, middle])
        faces.push(a, a - 3, a - 2, a, a - 2, a + 1);
    if (row === rows.length - 1) faces.push(1, middle, left, 1, right, middle);
  });
  return {
    corners: new Float32Array(corners),
    faces: new Uint32Array(faces),
  };
}

export function paperBoat() {
  const { halfLength, height } = BOAT;
  const [keel, rim] = [-0.02, height * 0.62];
  const halfWidth = halfLength * 0.36;
  const triangles = [-1, 1].flatMap((side): Corner[] => {
    const gunwale: Corner = [side * halfWidth, 0, rim];
    const peak: Corner = [side * halfWidth * 0.25, 0, height * 1.35];
    const fold: Corner = [side * halfWidth * 0.7, 0, keel + 0.03];
    const ends = [1, -1].map((end) => ({
      tip: [0, end * halfLength, height] as Corner,
      foot: [0, end * halfLength * 0.52, keel] as Corner,
      hem: [0, end * halfLength * 0.5, rim * 0.95] as Corner,
    }));
    const [bow, stern] = ends;
    return [
      ...[bow.tip, bow.foot, gunwale],
      ...[bow.foot, stern.foot, gunwale],
      ...[stern.foot, stern.tip, gunwale],
      ...ends.flatMap(({ hem }) => [peak, hem, fold]),
    ];
  });
  return new Float32Array(triangles.flat());
}
