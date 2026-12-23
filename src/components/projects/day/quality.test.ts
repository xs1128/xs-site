import { describe, expect, it } from 'vitest';
import { createQualityControl, type QualityControl } from './quality';

const EXPECTED = 1000 / 60;
const show = (
  control: QualityControl,
  frames: number,
  milliseconds: number,
) => {
  for (let i = 0; i < frames; i++) control.frame(milliseconds, EXPECTED);
  return control.current;
};
const sharpest = createQualityControl().current;

describe('the quality control', () => {
  it('stays sharp on a quick machine, whatever hiccups', () => {
    const control = createQualityControl();
    for (let i = 0; i < 20; i++) {
      show(control, 30, 16);
      expect(show(control, 2, 200)).toBe(sharpest);
    }
  });

  it('softens the water first, and the tree only when it must', () => {
    const control = createQualityControl();
    const first = show(control, 32, 30);
    expect(first.backdrop).toBeLessThan(1);
    expect(first.detail).toBe(1);
    expect(show(control, 32, 30).detail).toBeLessThan(1);
  });

  it('returns to full sharpness when fewer pixels do not help', () => {
    const control = createQualityControl();
    expect(show(control, 400, 33)).toBe(sharpest);
  });

  it('settles on a level that runs best when none runs well', () => {
    const control = createQualityControl();
    for (const milliseconds of [120, 90, 60, 30])
      show(control, 32, milliseconds);
    expect(show(control, 400, 30).detail).toBeLessThan(0.6);
  });

  it('climbs back once the machine has time again', () => {
    const control = createQualityControl();
    show(control, 32, 30);
    expect(show(control, 400, 16)).toBe(sharpest);
  });
});
