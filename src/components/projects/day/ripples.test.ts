import { describe, expect, it } from 'vitest';
import { MAX_RIPPLES, createRipples } from './ripples';

describe('the ripples', () => {
  it('fade in the order they came', () => {
    const ripples = createRipples();
    ripples.add(1, 0, 1);
    ripples.age(3);
    ripples.add(2, 0, 1);
    ripples.age(2);
    expect(ripples.count).toBe(1);
    expect([...ripples.data.slice(0, 4)]).toEqual([2, 0, 2, 1]);
  });

  it('make room for the newest', () => {
    const ripples = createRipples();
    for (let i = 0; i <= MAX_RIPPLES; i++) ripples.add(i, 0, 1);
    expect(ripples.count).toBe(MAX_RIPPLES);
    expect(ripples.data[0]).toBe(1);
    expect(ripples.data[(MAX_RIPPLES - 1) * 4]).toBe(MAX_RIPPLES);
  });
});
