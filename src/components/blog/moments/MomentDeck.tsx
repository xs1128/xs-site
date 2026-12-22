'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GalleryVertical,
  Layers,
} from 'lucide-react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { Moment } from '@/types/post';
import MomentCard, { type Throw } from './MomentCard';
import { previewOf } from './MomentImage';
import MomentLine, { type MomentLineHandle } from './MomentLine';
import type { Shape, Shapes } from './MomentPhoto';
import MomentViewer from './MomentViewer';
import styles from './moments.module.css';

const BUTTON_THROW: Throw = { x: -600, y: -90 };
/** Thrown photo, top photo, two that peek out, and one waiting behind them. */
const DEPTHS = [-1, 0, 1, 2, 3];
const FLIGHT_MS = 750;
const FLIGHT_GAP_MS = 70;

interface Spot {
  x: number;
  y: number;
  width: number;
}

function spotOf(element: HTMLElement): Spot {
  const box = element.getBoundingClientRect();
  return {
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
    width: element.offsetWidth, // The box is wider when the photo is tilted.
  };
}

/** Photos of the current view that are on screen, top of the pile first. */
function visiblePhotos(stage: HTMLElement): HTMLElement[] {
  const frame = stage.getBoundingClientRect();
  return [...stage.querySelectorAll<HTMLElement>('[data-moment]')]
    .filter((photo) => {
      const box = photo.getBoundingClientRect();
      const isHidden = ['-1', '3'].includes(photo.dataset.depth ?? '');
      return !isHidden && box.bottom > frame.top && box.top < frame.bottom;
    })
    .sort((a, b) => Number(a.dataset.depth) - Number(b.dataset.depth));
}

interface MomentDeckProps {
  moments: Moment[];
  isActive: boolean;
}

/** A pile of photos to throw, or the same photos hung in one line. */
export default function MomentDeck({ moments, isActive }: MomentDeckProps) {
  const [position, setPosition] = useState(0);
  const [exit, setExit] = useState(BUTTON_THROW);
  const [isLine, setIsLine] = useState(false);
  const [shapes, setShapes] = useState<Shapes>({});
  const [looking, setLooking] = useState<Moment | null>(null);
  const [line, setLine] = useState<Moment[]>(moments);
  const isStill = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<MomentLineHandle>(null);
  const takeOff = useRef<Map<string, Spot> | null>(null);
  const count = moments.length;
  const current = moments[position];

  const throwTop = useCallback(
    (thrown: Throw) => {
      setExit(thrown);
      setPosition((previous) => (previous + 1) % count);
    },
    [count],
  );

  const turn = (step: 1 | -1) => {
    if (step === 1) throwTop(BUTTON_THROW);
    else setPosition((previous) => (previous - 1 + count) % count);
  };

  const move = (step: 1 | -1) =>
    isLine ? lineRef.current?.step(step) : turn(step);

  // The first answer stays: another size rounds a little differently, and
  // the line would jump. Only a photo that fails to load overrules it.
  const onShape = useCallback((id: number, shape: Shape) => {
    setShapes((previous) =>
      id in previous && shape !== 'lost'
        ? previous
        : { ...previous, [id]: shape },
    );
  }, []);

  // Every shape is known before the line unfolds, so nothing moves in it.
  useEffect(() => {
    const previews = moments.map((moment) => {
      const preview = new Image();
      preview.onload = () =>
        onShape(moment.id, preview.naturalWidth / preview.naturalHeight || 1);
      preview.src = previewOf(moment.image);
      return preview;
    });
    return () => previews.forEach((preview) => (preview.onload = null));
  }, [moments, onShape]);

  const toggleLine = () => {
    if (stageRef.current && !isStill) {
      takeOff.current = new Map(
        visiblePhotos(stageRef.current).map((photo) => [
          photo.dataset.moment!,
          spotOf(photo),
        ]),
      );
    }
    if (isLine) {
      const nearest = lineRef.current?.nearest();
      if (nearest) setPosition(moments.indexOf(nearest));
    } else {
      setLine([...moments.slice(position), ...moments.slice(0, position)]);
    }
    setIsLine(!isLine);
  };

  // Each photo flies from where it was in the other view.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const spots = takeOff.current;
    takeOff.current = null;
    if (!stage || !spots?.size) return;
    const [anySpot] = spots.values();
    const easing = getComputedStyle(stage).getPropertyValue('--ease-out-quint');
    const flights = visiblePhotos(stage).map((photo, index) => {
      const from = spots.get(photo.dataset.moment!) ?? anySpot;
      const to = spotOf(photo);
      const flight = photo.animate(
        [
          {
            translate: `${from.x - to.x}px ${from.y - to.y}px`,
            scale: from.width / to.width,
            opacity: 1,
          },
          { translate: '0px 0px', scale: 1, opacity: 1 },
        ],
        {
          duration: FLIGHT_MS,
          delay: index * FLIGHT_GAP_MS,
          easing: easing.trim() || 'ease-out',
          fill: 'backwards',
        },
      );
      flight.pause();
      return flight;
    });
    // The first frame of a new view is slow to draw, so it is drawn standing
    // still. Otherwise the flight would skip its start.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => flights.forEach((f) => f.play()));
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      flights.forEach((flight) => flight.cancel());
    };
  }, [isLine]);

  if (!current) {
    return <p className={styles.empty}>No moments yet. Come back soon.</p>;
  }

  // In a small deck one photo would need two places, so the nearest wins.
  const depths = DEPTHS.filter((depth) =>
    depth < 0 ? count >= DEPTHS.length : depth < count,
  );
  const [Back, Forward] = isLine
    ? [ChevronUp, ChevronDown]
    : [ChevronLeft, ChevronRight];

  return (
    <div
      className={styles.deck}
      role="group"
      aria-label="Photos"
      onKeyDown={(event) => {
        if (count < 2) return;
        const step =
          event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        if (looking) {
          const next = moments.indexOf(looking) + step + count;
          setLooking(moments[next % count]);
        }
        if (!looking || !isLine) move(step);
      }}
    >
      <div
        ref={stageRef}
        className={styles.stage}
        style={
          {
            '--exit-x': `${exit.x}px`,
            '--exit-y': `${exit.y}px`,
            '--exit-turn': `${Math.sign(exit.x) * 24}deg`,
          } as React.CSSProperties
        }
      >
        {isLine ? (
          <MomentLine
            ref={lineRef}
            moments={line}
            shapes={shapes}
            isActive={isActive && !looking}
            onShape={onShape}
            onLook={setLooking}
          />
        ) : (
          depths.map((depth) => {
            const moment = moments[(position + depth + count) % count];
            return (
              <MomentCard
                key={moment.id}
                moment={moment}
                depth={depth}
                shape={shapes[moment.id]}
                canThrow={count > 1}
                onShape={onShape}
                onThrow={throwTop}
                onLook={setLooking}
              />
            );
          })
        )}
      </div>

      <p className={styles.announcement} aria-live="polite">
        {isLine
          ? `All ${count} photos in a line`
          : `Photo ${position + 1} of ${count}: ${current.title}`}
      </p>

      {count > 1 && (
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Previous photo"
            onClick={() => move(-1)}
          >
            <Back size={22} />
          </button>
          <button type="button" className={styles.toggle} onClick={toggleLine}>
            {isLine ? (
              <Layers size={17} strokeWidth={2.5} />
            ) : (
              <GalleryVertical size={17} strokeWidth={2.5} />
            )}
            {isLine ? 'Pile me up' : 'Marquee me'}
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Next photo"
            onClick={() => move(1)}
          >
            <Forward size={22} />
          </button>
        </div>
      )}

      {looking && (
        <MomentViewer moment={looking} onClose={() => setLooking(null)} />
      )}
    </div>
  );
}
