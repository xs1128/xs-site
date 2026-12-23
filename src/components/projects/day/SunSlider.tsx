import {
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { ArrowRight } from 'lucide-react';
import type { DayControls } from './loop';
import styles from './day-scene.module.css';

const STEP = 0.02;
const KEY_STEPS: Record<string, number> = {
  ArrowRight: STEP,
  ArrowUp: STEP,
  ArrowLeft: -STEP,
  ArrowDown: -STEP,
  PageUp: STEP * 5,
  PageDown: -STEP * 5,
  Home: -1,
  End: 1,
};

export interface SunSliderProps {
  ref: RefObject<HTMLDivElement | null>;
  day: RefObject<DayControls | null>;
}

export function SunSlider({ ref, day }: SunSliderProps) {
  const grabbedAt = useRef<number | null>(null);

  const grab = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    grabbedAt.current = event.clientX - left - width / 2;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const drag = (event: PointerEvent) => {
    if (grabbedAt.current !== null)
      day.current?.moveSunToX(event.clientX - grabbedAt.current);
  };
  const release = () => {
    grabbedAt.current = null;
  };
  const steer = (event: KeyboardEvent) => {
    const isShortcut = event.altKey || event.ctrlKey || event.metaKey;
    const step = KEY_STEPS[event.key];
    if (isShortcut || !step || !day.current) return;
    event.preventDefault();
    day.current.moveSun(day.current.sunTime() + step);
  };

  return (
    <div
      ref={ref}
      className={styles.sun}
      role="slider"
      tabIndex={0}
      aria-label="Move the sun"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
      aria-valuetext="Sunrise"
      onPointerDown={grab}
      onMouseDown={(event) => {
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
      }}
      onPointerMove={drag}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onKeyDown={steer}
    >
      <ArrowRight size={26} strokeWidth={2} aria-hidden="true" />
    </div>
  );
}
