import {
  useEffect,
  useRef,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  ArrowLeft,
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import type { DayControls } from './loop';
import { clamp } from './math';
import styles from './day-scene.module.css';

interface ToolButtonProps {
  ref?: RefObject<HTMLButtonElement | null>;
  icon: LucideIcon;
  onClick(): void;
  children: ReactNode;
}

function ToolButton({ ref, icon: Icon, onClick, children }: ToolButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      className="projects-button"
      onClick={onClick}
    >
      <Icon size={20} strokeWidth={2} aria-hidden="true" />
      {children}
    </button>
  );
}

export interface PersonViewProps {
  day: RefObject<DayControls | null>;
  steppedBack: boolean;
  paused: boolean;
  onStepBack(steppedBack: boolean): void;
  onPause(paused: boolean): void;
  onLeave(): void;
}

export function PersonView({
  day,
  steppedBack,
  paused,
  onStepBack,
  onPause,
  onLeave,
}: PersonViewProps) {
  const goBack = useRef<HTMLButtonElement>(null);
  const finger = useRef({ x: 0, turn: 0 });

  useEffect(() => goBack.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const leaveOnEscape = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') onLeave();
    };
    addEventListener('keydown', leaveOnEscape);
    return () => removeEventListener('keydown', leaveOnEscape);
  }, [onLeave]);

  const positionOf = ({
    clientX,
    clientY,
    currentTarget,
  }: PointerEvent<HTMLDivElement>) => ({
    x: clientX / currentTarget.clientWidth,
    y: clientY / currentTarget.clientHeight,
  });
  const lookAround = (event: PointerEvent<HTMLDivElement>) => {
    const { x, y } = positionOf(event);
    if (event.pointerType === 'mouse') {
      const tilt = 0.35 + clamp(0.5 - y, -0.5, 0.5) * 1.5;
      day.current?.setView({ turn: (x - 0.5) * 3.4, tilt });
    } else if (event.buttons) {
      const { current: last } = finger;
      last.turn -= (x - last.x) * 2.4;
      last.x = x;
      day.current?.setView({ turn: last.turn });
    }
  };

  return (
    <>
      <div
        className={styles.look}
        onPointerDown={(event) => {
          finger.current.x = positionOf(event).x;
        }}
        onPointerMove={lookAround}
      />
      <div className={styles.tools}>
        <ToolButton ref={goBack} icon={ArrowLeft} onClick={onLeave}>
          Go back
        </ToolButton>
        <ToolButton
          icon={steppedBack ? ZoomIn : ZoomOut}
          onClick={() => onStepBack(!steppedBack)}
        >
          {steppedBack ? 'Zoom in' : 'Zoom out'}
        </ToolButton>
        <ToolButton
          icon={paused ? Play : Pause}
          onClick={() => onPause(!paused)}
        >
          {paused ? 'Go on' : 'Pause'}
        </ToolButton>
      </div>
    </>
  );
}
