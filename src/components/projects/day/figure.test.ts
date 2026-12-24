import { describe, expect, it } from 'vitest';
import { createFigure } from './figure';
import { PERSON } from './measures';
import { createWanderer, wander } from './wanderer';

const FRAME = 1 / 30;

const furthestFrom = (surface: Float32Array, x: number, y: number) => {
  let furthest = 0;
  for (let i = 0; i < surface.length; i += 6)
    furthest = Math.max(
      furthest,
      (surface[i] - x) ** 2 + (surface[i + 1] - y) ** 2 + surface[i + 2] ** 2,
    );
  return Math.sqrt(furthest);
};

describe('the dressed person', () => {
  it('stays in one piece, whatever they do', () => {
    const figure = createFigure();
    const who = createWanderer();
    who.plan = [
      { kind: 'go', x: 2.6, y: -3, last: true },
      { kind: 'rest', left: 2 },
      { kind: 'go', x: -1, y: -3.6, last: true },
      { kind: 'push', left: 0.6 },
    ];
    for (let t = 0; t < 24; t += FRAME) {
      const greeting = t > 14 && t < 16 ? 1 : 0;
      wander(who, FRAME, greeting ? 2.5 : null);
      figure.move({ who, greeting, clock: t, eye: [0, -9, 2] }, FRAME);
      const furthest = furthestFrom(figure.surface, who.x, who.y);
      expect(furthest).toBeGreaterThan(PERSON.height * 0.9);
      expect(furthest).toBeLessThan(PERSON.height * 1.35);
    }
    expect(figure.surface.some(Number.isNaN)).toBe(false);
  });

  it('joins every corner into faces, and keeps the cloth still at rest', () => {
    const figure = createFigure();
    const pose = {
      who: createWanderer(),
      greeting: 0,
      clock: 1,
      eye: [0, -9, 2] as const,
    };
    figure.move(pose, 0);
    const before = figure.surface.slice();
    figure.move(pose, 0);
    expect(figure.surface).toEqual(before);
    const corners = figure.surface.length / 6;
    expect(figure.threads).toHaveLength(corners * 4);
    expect(Math.max(...figure.faces)).toBe(corners - 1);
  });
});
