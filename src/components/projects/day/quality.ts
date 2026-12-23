export interface Quality {
  detail: number;
  backdrop: number;
  leaves: number;
}

const LEVELS: readonly Quality[] = [
  { detail: 1, backdrop: 1, leaves: 1 },
  { detail: 1, backdrop: 0.65, leaves: 1 },
  { detail: 0.75, backdrop: 0.6, leaves: 0.8 },
  { detail: 0.55, backdrop: 0.45, leaves: 0.6 },
];
const LOWEST = LEVELS.length - 1;
const WARM_UP_FRAMES = 12;
const SAMPLE_FRAMES = 20;
const TOLERATED_LATE_FRAMES = 6;
const TOO_LATE = 1.3;
const SMOOTH_SAMPLES_BEFORE_CLIMB = 10;
const MAX_CLIMBS = 4;

export interface QualityControl {
  readonly current: Quality;
  frame(milliseconds: number, expected: number): void;
}

export function createQualityControl(): QualityControl {
  const pace = LEVELS.map(() => 0);
  let level = 0;
  let warmUp = WARM_UP_FRAMES;
  let sample: number[] = [];
  let smoothSamples = 0;
  let climbs = 0;
  let settled = false;

  const move = (next: number) => {
    level = next;
    smoothSamples = 0;
    warmUp = WARM_UP_FRAMES;
  };

  return {
    get current() {
      return LEVELS[level];
    },
    frame(milliseconds, expected) {
      if (settled || warmUp-- > 0) return;
      sample.push(milliseconds / expected);
      if (sample.length < SAMPLE_FRAMES) return;
      const lateness = sample.sort((a, b) => b - a)[TOLERATED_LATE_FRAMES];
      sample = [];
      if (lateness > TOO_LATE) {
        pace[level] = lateness;
        if (level < LOWEST) return move(level + 1);
        settled = true;
        return move(pace.findIndex((other) => other <= lateness * 1.1));
      }
      smoothSamples++;
      if (
        level > 0 &&
        climbs < MAX_CLIMBS &&
        smoothSamples >= SMOOTH_SAMPLES_BEFORE_CLIMB
      ) {
        climbs++;
        move(level - 1);
      }
    },
  };
}
