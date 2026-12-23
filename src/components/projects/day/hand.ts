import { mix } from './math';
import type { Stir } from './raft';

const MAX_SPEED = 7;
const STIRRING_SPEED = 0.02;
const RIPPLE_SPACING = 0.45;

interface Point {
  x: number;
  y: number;
}

export interface Hand {
  stir(water: Point | null, seconds: number): Stir | null;
  shedsRipple(): boolean;
}

export function createHand(): Hand {
  const moving: Stir = { x: 0, y: 0, vx: 0, vy: 0 };
  let last: Point | null = null;
  let travelled = 0;
  return {
    stir(water, seconds) {
      const from = last ?? water;
      last = water;
      if (!water || !from) return null;
      const [dx, dy] = [water.x - from.x, water.y - from.y];
      const distance = Math.hypot(dx, dy);
      const perSecond =
        Math.min(1, (MAX_SPEED * seconds) / (distance || 1)) / seconds;
      const ease = 1 - Math.exp(-seconds * 14);
      moving.vx = mix(moving.vx, dx * perSecond, ease);
      moving.vy = mix(moving.vy, dy * perSecond, ease);
      moving.x = water.x;
      moving.y = water.y;
      travelled += distance;
      return Math.hypot(moving.vx, moving.vy) > STIRRING_SPEED ? moving : null;
    },
    shedsRipple() {
      if (travelled <= RIPPLE_SPACING) return false;
      travelled = 0;
      return true;
    },
  };
}
