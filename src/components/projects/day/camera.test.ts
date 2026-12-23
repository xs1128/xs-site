import { describe, expect, it } from 'vitest';
import {
  EVENING,
  MORNING,
  createScenery,
  isBehindRoots,
  letterPullAt,
  project,
  screenToWater,
  sunOnScreen,
  timeAtSunX,
  type Moment,
} from './camera';
import { LEAF_SUN, LETTER, PERSON } from './measures';
import { createWanderer } from './wanderer';

const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };

const compose = createScenery({
  cream: '#f2e9d8',
  card: '#e4d9c2',
  accent: '#E5532C',
  charcoal: '#2A2F35',
});
const sceneAt = (moment: Partial<Moment>, screen = DESKTOP) =>
  compose(
    {
      time: 0,
      dive: 0,
      inPerson: 0,
      stepBack: 0,
      turn: 0,
      tilt: 0,
      greeting: 0,
      clock: 0,
      who: createWanderer(),
      ...moment,
    },
    screen,
  );

describe('the camera and the light', () => {
  it('spells a letter only while the sun rests', () => {
    for (const nudge of [-0.05, 0, 0.05]) {
      expect(letterPullAt(MORNING + nudge)).toEqual([1, 0]);
      expect(letterPullAt(EVENING + nudge)).toEqual([0, 1]);
    }
    for (const time of [0, 0.48, 1]) expect(letterPullAt(time)).toEqual([0, 0]);
  });

  it('grows the tree all day, and never back', () => {
    const sizes = Array.from(
      { length: 51 },
      (_, i) => sceneAt({ time: i / 50 }).growth,
    );
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(sizes[0]).toBeLessThan(0.2);
    expect(sizes[50]).toBeCloseTo(1);
  });

  it('shows both letters whole on every screen', () => {
    for (const screen of [DESKTOP, { width: 1920, height: 1080 }, PHONE])
      for (const [time, side] of [
        [MORNING, 1],
        [EVENING, -1],
      ]) {
        const scene = sceneAt({ time }, screen);
        for (const [right, far] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]) {
          const x = side * LETTER.offsetX + (right * LETTER.width) / 2;
          const y = LETTER.y + (far * LETTER.depth) / 2;
          const spot = project(scene, [x, y, 0], screen)!;
          expect(spot.x).toBeGreaterThan(0);
          expect(spot.x).toBeLessThan(screen.width);
          expect(spot.y).toBeLessThan(screen.height);
          const water = screenToWater(scene, spot, screen)!;
          expect(water.x).toBeCloseTo(x);
          expect(water.y).toBeCloseTo(y);
        }
        const sky = { x: screen.width / 2, y: 10 };
        expect(screenToWater(scene, sky, screen)).toBeNull();
      }
  });

  it('sees through the eyes of the person, who can turn round', () => {
    const { eye } = sceneAt({ time: MORNING, inPerson: 1 });
    expect(eye[0]).toBeCloseTo(PERSON.x);
    expect(eye[1]).toBeCloseTo(PERSON.y);
    const { axes } = sceneAt({ time: MORNING, inPerson: 1, turn: Math.PI });
    expect(axes[4]).toBeCloseTo(-1);
  });

  it('knows when the roots hide the person', () => {
    const who = createWanderer();
    const isHidden = (moment: Partial<Moment>) =>
      isBehindRoots(sceneAt({ time: MORNING, ...moment }));
    expect(isHidden({ who })).toBe(false);
    expect(isHidden({ who: { ...who, x: 0, y: 3 } })).toBe(true);
  });

  it('ends inside the sun of leaves', () => {
    const { eye, flight } = sceneAt({ time: 1, dive: 1 });
    const gap = Math.hypot(...eye.map((v, i) => v - LEAF_SUN.center[i]));
    expect(gap).toBeLessThan(LEAF_SUN.radius);
    expect(flight).toBe(1);
  });

  it('finds the time again from where the sun was dragged', () => {
    for (const time of [0, 0.3, 1])
      expect(timeAtSunX(sunOnScreen(time, PHONE).x, PHONE.width)).toBeCloseTo(
        time,
      );
    expect(timeAtSunX(-50, PHONE.width)).toBe(0);
  });

  it('keeps every colour within range all day', () => {
    for (let time = 0; time <= 1; time += 0.05) {
      const parts = Object.values(sceneAt({ time }).colours).flat();
      expect(Math.min(...parts)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...parts)).toBeLessThanOrEqual(1);
    }
  });
});
