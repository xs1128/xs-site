import { createOutfit } from './outfit';
import { poseSkeleton, type Pose } from './skeleton';

export interface Figure {
  readonly surface: Float32Array;
  readonly threads: Float32Array;
  readonly faces: Uint32Array;
  move(pose: Pose, seconds: number): void;
}

export function createFigure(): Figure {
  const { surface, threads, faces, wear } = createOutfit();
  return {
    surface,
    threads,
    faces,
    move(pose, seconds) {
      wear(poseSkeleton(pose), pose.clock, seconds);
    },
  };
}
