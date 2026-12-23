'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Eye } from 'lucide-react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { startDay, type DayControls } from './loop';
import { PersonView } from './PersonView';
import { SunSlider } from './SunSlider';
import styles from './day-scene.module.css';

const MAX_CONTEXT_LOSSES = 2;

export interface DaySceneProps {
  children: ReactNode;
}

export function DayScene({ children }: DaySceneProps) {
  const reducedMotion = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sun = useRef<HTMLDivElement>(null);
  const person = useRef<HTMLButtonElement>(null);
  const day = useRef<DayControls | null>(null);

  const [contextLosses, setContextLosses] = useState(0);
  const [isUnavailable, setIsUnavailable] = useState(false);
  const [inPerson, setInPerson] = useState(false);
  const [steppedBack, setSteppedBack] = useState(false);
  const [pausedByVisitor, setPausedByVisitor] = useState<boolean | null>(null);
  const isPlain = isUnavailable || contextLosses > MAX_CONTEXT_LOSSES;
  const paused = pausedByVisitor ?? reducedMotion;

  const leavePerson = useCallback(() => {
    setInPerson(false);
    setSteppedBack(false);
  }, []);
  const goBack = useCallback(() => {
    leavePerson();
    stage.current?.focus({ preventScroll: true });
  }, [leavePerson]);

  useEffect(() => {
    if (isPlain) return;
    const controls = startDay(
      {
        section: section.current!,
        canvas: canvas.current!,
        sun: sun.current!,
        person: person.current!,
      },
      {
        reducedMotion,
        onHidden: leavePerson,
        onContextLost: () => setContextLosses((losses) => losses + 1),
        onUnavailable: () => setIsUnavailable(true),
      },
    );
    day.current = controls;
    return () => {
      day.current = null;
      controls.destroy();
    };
  }, [reducedMotion, isPlain, contextLosses, leavePerson]);

  useEffect(() => {
    day.current?.setView({ inPerson, steppedBack, paused });
  }, [inPerson, steppedBack, paused, reducedMotion, contextLosses]);

  const notice = (noticed: boolean) => day.current?.setView({ noticed });

  return (
    <section
      ref={section}
      className={styles.day}
      data-surface
      data-tone="light"
      data-plain={isPlain || undefined}
      data-inside={inPerson || undefined}
      aria-label="A day by the mangrove"
    >
      <div className={styles.intro} inert={inPerson}>
        {children}
      </div>
      <div ref={stage} className={styles.stage} tabIndex={-1}>
        <canvas
          key={`${reducedMotion}-${contextLosses}`}
          ref={canvas}
          className={styles.canvas}
          aria-hidden="true"
        />
        <h2 className={styles.morning}>
          Day one:
          <br />
          under
          <br />
          construction. <small>27 February 2026</small>
        </h2>
        <h2 className={styles.evening}>
          I refine,
          <br />
          redesign
          <br />
          and refactor. <small>250+ commits so far</small>
        </h2>
        {!isPlain && (
          <>
            <SunSlider ref={sun} day={day} />
            <button
              ref={person}
              type="button"
              className={styles.person}
              hidden
              onPointerEnter={() => notice(true)}
              onPointerLeave={() => notice(false)}
              onFocus={() => notice(true)}
              onBlur={() => notice(false)}
              onClick={() => setInPerson(true)}
            >
              <span>
                <Eye size={16} strokeWidth={2} aria-hidden="true" />
                <b>See through their eyes</b>
              </span>
            </button>
          </>
        )}
        {inPerson && (
          <PersonView
            day={day}
            steppedBack={steppedBack}
            paused={paused}
            onStepBack={setSteppedBack}
            onPause={setPausedByVisitor}
            onLeave={goBack}
          />
        )}
      </div>
    </section>
  );
}
