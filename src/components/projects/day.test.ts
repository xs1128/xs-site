import { describe, expect, it } from 'vitest';
import { createDay, EVENING, MORNING, sunAt, timeAt, type Moment } from './day';
import { BEAM, PERSON } from './stone-pile';
import { createWanderer } from './wanderer';

const day = createDay({
  cream: '#f2e9d8',
  card: '#e4d9c2',
  accent: '#E5532C',
  charcoal: '#2A2F35',
});

const at = (moment: Partial<Moment>, width = 1280, height = 720) =>
  day(
    {
      time: 0,
      dive: 0,
      ember: 0,
      eyes: 0,
      half: 0,
      turn: 0,
      tilt: 0,
      climb: 0,
      touch: 0,
      who: createWanderer(),
      ...moment,
    },
    width,
    height,
  );

describe('the day', () => {
  it('rests on the two beams the stone was cut for', () => {
    for (const [rest, side] of [
      [MORNING, -1],
      [EVENING, 1],
    ])
      for (const nudge of [-0.05, 0, 0.05]) {
        const { beam } = at({ time: rest + nudge });
        expect(beam[0]).toBeCloseTo(side * BEAM.slant);
        expect(beam[1]).toBeCloseTo(BEAM.lean);
      }
  });

  it('spells a letter only while the sun rests', () => {
    expect(at({ time: MORNING }).word).toEqual([1, 0]);
    expect(at({ time: EVENING }).word).toEqual([0, 1]);
    expect(at({ time: 0.48 }).word).toEqual([0, 0]);
  });

  it('goes over to the person, who can turn from the sun', () => {
    const { eye } = at({ time: MORNING, eyes: 1 });
    expect(eye[0]).toBeCloseTo(PERSON.x);
    expect(eye[1]).toBeCloseTo(PERSON.y);
    expect(at({ time: MORNING, eyes: 1, turn: Math.PI }).sun[0]).toBeLessThan(
      -1000,
    );
  });

  it('ends inside the sun in the stone', () => {
    const { eye, ball } = at({ time: 1, dive: 1 });
    const gap = Math.hypot(...eye.map((v, i) => v - ball[i]));
    expect(gap).toBeLessThan(ball[3]);
  });

  it('finds the time again from where the sun was dragged', () => {
    for (const time of [0, 0.3, 1])
      expect(timeAt(sunAt(time, 390, 844)[0], 390)).toBeCloseTo(time);
    expect(timeAt(-50, 390)).toBe(0);
  });

  it('keeps every colour within range all day', () => {
    for (let time = 0; time <= 1; time += 0.05)
      for (const colour of Object.values(at({ time }, 390, 844).colours))
        for (const part of colour) {
          expect(part).toBeGreaterThanOrEqual(0);
          expect(part).toBeLessThanOrEqual(1);
        }
  });
});
