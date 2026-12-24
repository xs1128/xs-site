import { describe, expect, it } from 'vitest';
import { seededRandom, wrapAngle } from './math';
import { BOAT, ROOT_RADIUS } from './measures';
import { createWanderer, roam, wander, type Wanderer } from './wanderer';

const play = (who: Wanderer, seconds: number, visitor?: number) => {
  const ripples = [];
  for (let t = 0; t < seconds; t += 1 / 60)
    ripples.push(...wander(who, 1 / 60, visitor));
  return ripples;
};
const distance = ({ x, y }: { x: number; y: number }) => Math.hypot(x, y);
const alwaysPush = () => 0.9;

describe('the person in the shallows', () => {
  it('strolls about for ten minutes and never gets lost', () => {
    for (const seed of [1, 7, 42]) {
      const who = createWanderer();
      const random = seededRandom(seed);
      const seen = { plans: 0, rested: 0, inFront: 0, steps: 0 };
      const most = { busy: 0, distance: 0, boat: 0 };
      const least = { distance: Infinity, y: Infinity };
      let plannedAt = 0;
      for (let t = 0; t < 600; t += 0.1) {
        if (!who.plan.length) {
          roam(who, random);
          seen.plans++;
          plannedAt = t;
        }
        play(who, 0.1);
        if (who.plan[0]?.kind === 'rest') seen.rested += 0.1;
        if (who.y < 0) seen.inFront++;
        seen.steps++;
        most.busy = Math.max(most.busy, t - plannedAt);
        most.distance = Math.max(most.distance, distance(who));
        most.boat = Math.max(most.boat, distance(who.boat));
        least.distance = Math.min(least.distance, distance(who));
        least.y = Math.min(least.y, who.y);
      }
      expect(most.busy).toBeLessThan(75);
      expect(most.distance).toBeLessThan(5.1);
      expect(most.boat).toBeLessThan(5.3);
      expect(least.distance).toBeGreaterThan(ROOT_RADIUS);
      expect(least.y).toBeGreaterThan(-4.6);
      expect(seen.plans).toBeGreaterThan(25);
      expect(seen.rested).toBeGreaterThan(90);
      expect(seen.inFront / seen.steps).toBeGreaterThan(0.6);
      expect(who.boat.x).not.toBe(BOAT.x);
    }
  });

  it('pushes the paper boat, again and again, from anywhere', () => {
    const who = createWanderer();
    for (let i = 0; i < 8; i++) {
      const { x, y } = who.boat;
      roam(who, alwaysPush);
      play(who, 45);
      expect(who.plan).toEqual([]);
      expect([who.speed, who.lean]).toEqual([0, 0]);
      expect(Math.hypot(who.boat.x - x, who.boat.y - y)).toBeGreaterThan(0.5);
      expect(distance(who.boat)).toBeLessThan(5.3);
    }
  });

  it('stops and turns to a visitor, then goes on', () => {
    const who = createWanderer();
    who.plan = [{ kind: 'go', x: 2.4, y: -2.8, last: true }];
    play(who, 2);
    play(who, 4, Math.PI);
    const { x, y } = who;
    expect(who.speed).toBe(0);
    expect(Math.abs(wrapAngle(who.heading - Math.PI))).toBeLessThan(0.05);
    play(who, 1, Math.PI);
    expect([who.x, who.y]).toEqual([x, y]);
    play(who, 5);
    expect(Math.hypot(who.x - x, who.y - y)).toBeGreaterThan(0.3);
    wander(who, 0);
    expect(Object.values(who).some(Number.isNaN)).toBe(false);
  });

  it('turns no faster than a person can', () => {
    const who = createWanderer();
    let fastest = 0;
    for (let t = 0; t < 4; t += 1 / 60) {
      const before = who.heading;
      wander(who, 1 / 60, Math.PI * 0.9);
      fastest = Math.max(fastest, Math.abs(who.heading - before) * 60);
    }
    expect(fastest).toBeLessThan(1.8);
  });

  it('keeps clear of the roots, and leaves ripples on the water', () => {
    const who = createWanderer();
    who.plan = [{ kind: 'go', x: 0, y: 0, last: true }];
    const ripples = play(who, 10);
    expect(distance(who)).toBeCloseTo(ROOT_RADIUS + 0.1, 1);
    expect(ripples.length).toBeGreaterThan(3);
  });
});
