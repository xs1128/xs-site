export const MAX_RIPPLES = 24;
const LIFETIME = 4.5;
const FIELDS = 4;

export interface Ripples {
  data: Float32Array;
  readonly count: number;
  add(x: number, y: number, strength: number): void;
  age(seconds: number): void;
}

export function createRipples(): Ripples {
  const data = new Float32Array(MAX_RIPPLES * FIELDS);
  let count = 0;
  const dropOldest = (gone: number) => {
    data.copyWithin(0, gone * FIELDS, count * FIELDS);
    count -= gone;
  };
  return {
    data,
    get count() {
      return count;
    },
    add(x, y, strength) {
      if (count === MAX_RIPPLES) dropOldest(1);
      data.set([x, y, 0, strength], count * FIELDS);
      count++;
    },
    age(seconds) {
      let faded = 0;
      for (let i = 0; i < count; i++) {
        data[i * FIELDS + 2] += seconds;
        if (data[i * FIELDS + 2] > LIFETIME) faded = i + 1;
      }
      if (faded) dropOldest(faded);
    },
  };
}
