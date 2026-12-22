'use client';

import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { Moment } from '@/types/post';
import MomentPhoto, { ratioOf, type Shape, type Shapes } from './MomentPhoto';
import styles from './moments.module.css';

const DRIFT_PX_PER_S = 30;
/** How fast the drift picks up and dies down. */
const EASE_MS = 500;
/** Time for the photos to fly out of the pile before the line moves. */
const INTRO_MS = 1100;
const HOLD_MS = 1600;
/** Enough photos to fill the box, so the loop never shows its end. */
const MIN_PHOTOS = 6;

export interface MomentLineHandle {
  step: (direction: 1 | -1) => void;
  /** The photo closest to the middle of the box. */
  nearest: () => Moment;
}

interface MomentLineProps {
  ref: Ref<MomentLineHandle>;
  moments: Moment[];
  shapes: Shapes;
  isActive: boolean;
  onShape: (id: number, shape: Shape) => void;
  onLook: (moment: Moment) => void;
}

/** Only photos near the box swing: each one costs the GPU a layer. The page
    clock sets their angle, so both copies of a photo always agree. */
function swingNearby(scroller: HTMLElement, list: HTMLElement) {
  const top = scroller.scrollTop - scroller.clientHeight / 2;
  const bottom = top + scroller.clientHeight * 2;
  const items = [...list.children] as HTMLElement[];
  const nearby = items.map(
    (item) =>
      item.offsetTop < bottom && item.offsetTop + item.offsetHeight > top,
  );
  items.forEach((item, index) => {
    if (nearby[index] === item.hasAttribute('data-near')) return;
    item.toggleAttribute('data-near', nearby[index]);
    if (!nearby[index]) return;
    const swing = item.querySelector(`.${styles.swing}`);
    for (const animation of swing?.getAnimations() ?? []) {
      animation.startTime = 0;
    }
  });
}

/** Every photo clipped to one rope that drifts by, and scrolls by hand. */
export default function MomentLine({
  ref,
  moments,
  shapes,
  isActive,
  onShape,
  onLook,
}: MomentLineProps) {
  const isStill = useReducedMotion();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const holdUntil = useRef(0);
  const isHeld = useRef(false);
  const [loaded, setLoaded] = useState<ReadonlySet<number>>(new Set());

  // Two equal halves: jumping by one half is invisible, so the line is endless.
  const half = useMemo(
    () =>
      Array.from(
        { length: Math.ceil(MIN_PHOTOS / moments.length) },
        () => moments,
      ).flat(),
    [moments],
  );

  const hold = (time: number) => {
    holdUntil.current = Math.max(holdUntil.current, performance.now() + time);
  };

  // Jumps a half when either end is near, so scrolling never meets one.
  const settle = () => {
    const scroller = scrollerRef.current!;
    const list = listRef.current!;
    const loop = list.offsetHeight / 2;
    const end = scroller.scrollHeight - scroller.clientHeight;
    if (scroller.scrollTop <= 1) scroller.scrollTop += loop;
    else if (scroller.scrollTop >= end - 1) scroller.scrollTop -= loop;
    swingNearby(scroller, list);
  };

  // Starts on the second half, with room to go both ways and no jump later.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current!;
    const list = listRef.current!;
    scroller.scrollTop = list.offsetHeight / 2;
    swingNearby(scroller, list);
  }, []);

  useImperativeHandle(ref, () => {
    const nearestIndex = () => {
      const scroller = scrollerRef.current!;
      const middle = scroller.scrollTop + scroller.clientHeight / 2;
      const gaps = ([...listRef.current!.children] as HTMLElement[]).map(
        (item) => Math.abs(item.offsetTop + item.offsetHeight / 2 - middle),
      );
      return gaps.indexOf(Math.min(...gaps));
    };
    return {
      step: (direction) => {
        const scroller = scrollerRef.current!;
        const list = listRef.current!;
        const loop = list.offsetHeight / 2;
        let index = nearestIndex() + direction;
        if (index < 1) {
          scroller.scrollTop += loop;
          index += half.length;
        } else if (index > list.children.length - 2) {
          scroller.scrollTop -= loop;
          index -= half.length;
        }
        const item = list.children[index] as HTMLElement;
        hold(HOLD_MS);
        scroller.scrollTo({
          top: item.offsetTop + (item.offsetHeight - scroller.clientHeight) / 2,
          behavior: isStill ? 'auto' : 'smooth',
        });
      },
      nearest: () => half[nearestIndex() % half.length],
    };
  }, [half, isStill]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const list = listRef.current;
    if (!scroller || !list || !isActive || isStill) return;

    hold(INTRO_MS);
    let rest = 0;
    let pace = 0;
    let last = 0;
    let frame = 0;

    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      const elapsed = last ? Math.min(now - last, 50) : 0;
      last = now;
      // Someone is scrolling: stop at once, or the two would fight.
      if (now < holdUntil.current) {
        pace = 0;
        return;
      }
      const target = isHeld.current ? 0 : 1;
      if (pace === target && target === 0) return;
      const change = elapsed / EASE_MS;
      pace += Math.min(change, Math.max(-change, target - pace));
      rest += (elapsed / 1000) * DRIFT_PX_PER_S * pace;
      // Scrolling rounds to whole pixels; the list itself carries the rest.
      const whole = Math.floor(rest);
      if (whole) scroller.scrollTop += whole;
      rest -= whole;
      list.style.transform = `translate3d(0, ${-rest}px, 0)`;
    };

    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = 0;
      if (entry.isIntersecting) frame = requestAnimationFrame(step);
    });
    visibility.observe(scroller);

    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
    };
  }, [isActive, isStill]);

  const letGo = () => {
    isHeld.current = false;
  };
  const letGoOfTouch = () => {
    isHeld.current = false;
    hold(HOLD_MS);
  };

  return (
    <div
      ref={scrollerRef}
      className={styles.line}
      onScroll={settle}
      onWheel={() => hold(HOLD_MS)}
      onTouchStart={() => {
        isHeld.current = true;
        hold(HOLD_MS);
      }}
      onTouchMove={() => hold(HOLD_MS)}
      onTouchEnd={letGoOfTouch}
      onTouchCancel={letGoOfTouch}
      onPointerOver={(event) => {
        if (event.pointerType === 'mouse') {
          isHeld.current = !!(event.target as Element).closest('[data-moment]');
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') letGo();
      }}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) isHeld.current = true;
      }}
      onBlur={letGo}
    >
      <ul ref={listRef} className={styles.lineList}>
        {[...half, ...half].map((moment, index) => {
          // Screen readers and Tab meet each photo once, where the line starts.
          const place = index - half.length;
          const isCopy = place < 0 || place >= moments.length;
          return (
            <li
              key={index}
              className={styles.lineItem}
              aria-hidden={isCopy}
              data-first={place >= 0 && place < 3 ? '' : undefined}
            >
              <span className={styles.rope} />
              <div
                className={styles.hung}
                data-moment={moment.id}
                style={
                  {
                    '--ratio': ratioOf(shapes[moment.id]),
                  } as React.CSSProperties
                }
              >
                <div
                  className={styles.swing}
                  style={{
                    animationDelay: `${((index % half.length) % 5) * -1.3}s`,
                  }}
                >
                  <span className={styles.clip} />
                  <MomentPhoto
                    moment={moment}
                    shape={shapes[moment.id]}
                    onShape={onShape}
                    onLook={() => onLook(moment)}
                    onLoad={() =>
                      setLoaded((previous) =>
                        previous.has(moment.id)
                          ? previous
                          : new Set(previous).add(moment.id),
                      )
                    }
                    // Once one copy has it, the other takes it from the cache.
                    isLazy={
                      !loaded.has(moment.id) && !(place >= 0 && place < 3)
                    }
                    tabIndex={isCopy ? -1 : undefined}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
