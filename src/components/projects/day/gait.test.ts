import { describe, expect, it } from 'vitest';
import {
  FULL_PACE,
  SIDES,
  STANCE,
  advanceGait,
  createGait,
  footPose,
  phaseOf,
  type Body,
} from './gait';

const FRAME = 1 / 60;

function play(
  body: Body,
  seconds: number,
  change: (body: Body, time: number) => void,
  watch: (gait: ReturnType<typeof createGait>) => void = () => {},
) {
  const gait = createGait(body);
  let steps = 0;
  for (let time = 0; time < seconds; time += FRAME) {
    change(body, time);
    body.heading += body.spin * FRAME;
    body.x += Math.sin(body.heading) * body.speed * FULL_PACE * FRAME;
    body.y += Math.cos(body.heading) * body.speed * FULL_PACE * FRAME;
    steps += advanceGait(body, gait, FRAME).length;
    watch(gait);
  }
  return { gait, steps };
}
const still = (): Body => ({ x: 0, y: 0, heading: 0, speed: 0, spin: 0 });

describe('the steps', () => {
  it('never moves a foot that stands on the ground', () => {
    const last = SIDES.map(() => ({ x: 0, y: 0, stood: false }));
    play(
      still(),
      12,
      (body, time) => {
        body.speed = time > 1 && time < 7 ? 1 : 0;
        body.spin = time > 3 && time < 10 ? 1.2 : 0;
      },
      (gait) =>
        SIDES.forEach((side, i) => {
          const { x, y } = footPose(gait, side);
          const stood = phaseOf(gait, side) < STANCE;
          if (stood && last[i].stood)
            expect(Math.hypot(x - last[i].x, y - last[i].y)).toBeLessThan(1e-9);
          last[i] = { x, y, stood };
        }),
    );
  });

  it('keeps at least one foot down, and lifts each in turn', () => {
    const lifted = [0, 0];
    play(
      still(),
      8,
      (body) => (body.speed = 1),
      (gait) => {
        const swinging = SIDES.map((side) => phaseOf(gait, side) >= STANCE);
        expect(swinging[0] && swinging[1]).toBe(false);
        swinging.forEach((isUp, i) => (lifted[i] += Number(isUp)));
      },
    );
    expect(lifted[0]).toBeGreaterThan(100);
    expect(lifted[1]).toBeGreaterThan(100);
  });

  it('takes a natural number of steps', () => {
    const { steps } = play(still(), 60, (body) => (body.speed = 1));
    expect(steps).toBeGreaterThan(85);
    expect(steps).toBeLessThan(115);
  });

  it('brings both feet home after a stop or a turn, then waits', () => {
    const body = still();
    const { gait } = play(body, 9, (body, time) => {
      body.speed = time < 3 ? 1 : 0;
      body.spin = time > 3 && time < 5 ? 1.5 : 0;
    });
    const { phase } = gait;
    for (const side of SIDES) {
      const { x, y, heading } = footPose(gait, side);
      expect(Math.hypot(x - body.x, y - body.y)).toBeLessThan(0.05);
      expect(Math.abs(heading - body.heading)).toBeLessThan(0.55);
    }
    expect(advanceGait(body, gait, FRAME)).toEqual([]);
    expect(gait.phase).toBe(phase);
  });
});
