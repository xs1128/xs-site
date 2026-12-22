import { describe, expect, it } from 'vitest';
import { createDay, MORNING } from './day';
import { LOOSE } from './stone-pile';
import {
  begin,
  createWanderer,
  isMoving,
  touchesRed,
  wander,
  type Wanderer,
} from './wanderer';

const day = createDay({
  cream: '#f2e9d8',
  card: '#e4d9c2',
  accent: '#E5532C',
  charcoal: '#2A2F35',
});
const pile = (who: Wanderer, dive = 0) =>
  day(
    {
      time: dive ? 1 : MORNING,
      dive,
      ember: 0,
      eyes: 1,
      half: 0,
      turn: 0,
      tilt: 0,
      climb: 0,
      touch: 0,
      who,
    },
    1280,
    720,
  );
const play = (who: Wanderer, seconds: number, dive = 0, playing = true) => {
  const stones = pile(who, dive);
  const marks = [];
  for (let t = 0; t < seconds; t += 1 / 60)
    marks.push(...wander(who, playing, stones, 1 / 60));
  return marks;
};
const away = ({ x, y }: { x: number; y: number }) => Math.hypot(x, y);

describe('the person on the sand', () => {
  it('climbs past the red stone to the top, and comes down again', () => {
    const who = createWanderer();
    begin(who, 'climb');
    let red = false;
    for (let i = 0; i < 100; i++) {
      play(who, 0.1);
      red ||= touchesRed(who);
    }
    expect(red).toBe(true);
    expect(who.plan).toEqual([]);
    expect(isMoving(who)).toBe(false);
    expect(who.z).toBeGreaterThan(4.9);
    expect(away(who)).toBeLessThan(0.1);

    begin(who, 'climb');
    play(who, 9);
    expect(who.plan).toEqual([]);
    expect(who.climbing).toBe(false);
    expect(who.z).toBe(0);
  });

  it('walks all the way round the pile and never through it', () => {
    const who = createWanderer();
    begin(who, 'walk');
    const sides = new Set<string>();
    let nearest = 9;
    let feet = 0;
    for (let i = 0; i < 260 && who.plan.length; i++) {
      feet += play(who, 0.1).length;
      sides.add(`${who.x > 0} ${who.y > 0}`);
      nearest = Math.min(nearest, away(who));
    }
    expect(who.plan).toEqual([]);
    expect(sides.size).toBe(4);
    expect(nearest).toBeGreaterThan(2);
    expect(feet).toBeGreaterThan(80);
    // The loose stone lies where it lay.
    expect(who.loose.x).toBe(LOOSE.x);
  });

  it('pushes the loose stone, again and again, from wherever he is', () => {
    const who = createWanderer();
    for (let i = 0; i < 8; i++) {
      const { x, y } = who.loose;
      begin(who, 'push');
      play(who, 25);
      expect(who.plan).toEqual([]);
      expect(isMoving(who)).toBe(false);
      expect(Math.hypot(who.loose.x - x, who.loose.y - y)).toBeGreaterThan(0.5);
      expect(away(who.loose)).toBeLessThan(8);
    }
  });

  it('holds still when paused, half way up too', () => {
    const who = createWanderer();
    begin(who, 'climb');
    play(who, 4);
    play(who, 1, 0, false);
    const { x, y, z } = who;
    expect(z).toBeGreaterThan(0.5);
    play(who, 2, 0, false);
    expect([who.x, who.y, who.z]).toEqual([
      expect.closeTo(x),
      expect.closeTo(y),
      expect.closeTo(z),
    ]);
    play(who, 8);
    expect(who.z).toBeGreaterThan(4.9);
  });

  it('comes down before the next move, and rides a drifting stone', () => {
    const who = createWanderer();
    begin(who, 'climb');
    play(who, 9);
    const { z } = who;
    wander(who, false, { ...pile(who), settled: false }, 0.02);
    play(who, 0.5, 0.6);
    expect(who.z).toBeGreaterThan(z + 1);

    const next = createWanderer();
    begin(next, 'climb');
    play(next, 9);
    begin(next, 'walk');
    play(next, 40);
    expect(next.plan).toEqual([]);
    expect(next.z).toBe(0);
    expect(away(next)).toBeGreaterThan(2.5);
  });
});
