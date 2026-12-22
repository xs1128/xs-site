'use client';

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CircleArrowRight,
  Eye,
  Footprints,
  Mountain,
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  DAY,
  EVENING,
  MORNING,
  REST,
  createDay,
  isSettled,
  project,
  sunAt,
  timeAt,
} from './day';
import { PERSON } from './stone-pile';
import { createPrints } from './prints';
import {
  begin,
  createWanderer,
  isMoving,
  touchesRed,
  wander,
  type Move,
} from './wanderer';
import type { DayRenderer } from './DayRenderer';
import styles from './day-scene.module.css';

const STEP = 0.02;
// Without scroll to bring it back, the sun may not leave the sky.
const LAST_LIGHT = 0.86;
// Through the person's eyes one first looks up at the stones, then ahead.
const TILT = 0.5;
const AHEAD = 0.1;
const MOVES = [
  ['walk', 'Walk', Footprints],
  ['push', 'Push', CircleArrowRight],
  ['climb', 'Climb', Mountain],
] as const;
const clamp = (value: number, most: number) =>
  Math.min(most, Math.max(-most, value));

const near = (time: number, rest: number) => Math.abs(time - rest) <= REST;

function describe(time: number) {
  if (near(time, MORNING)) return 'Morning. The shadow is an X.';
  if (near(time, EVENING)) return 'Evening. The shadow is an S.';
  if (time < MORNING) return 'Sunrise';
  if (time < EVENING) return 'Midday';
  return time < 0.94 ? 'Sunset' : 'Night';
}

export interface DaySceneProps {
  // Lies over the sunrise and scrolls away with it.
  children: ReactNode;
}

// A pile of river stones whose shadow melts into the owner's initials: an X in
// the morning and an S in the evening.
// Scrolling moves the sun, and dragging the sun scrolls: one value drives both.
// After dark the pile opens, and the way leads into the red stone, now the sun.
// Tapping the person on the sand shows it all through their eyes.
export function DayScene({ children }: DaySceneProps) {
  const reduced = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sun = useRef<HTMLDivElement>(null);
  const goTo = useRef<(time: number) => void>(() => {});
  // Where the sun is heading: quick keys must not start from where it still is.
  const heading = useRef<() => number>(() => 0);
  const settleDown = useRef(() => {});
  const held = useRef<number | null>(null);
  const [plain, setPlain] = useState(false);
  const person = useRef<HTMLButtonElement>(null);
  const goBack = useRef<HTMLButtonElement>(null);
  const [inside, setInside] = useState(false);
  const [half, setHalf] = useState(false);
  const [high, setHigh] = useState(false);
  const [move, setMove] = useState<Move | null>(null);
  const [paused, setPaused] = useState(false);
  // What the visitor asks for: a move, and where to look.
  const look = useRef({
    on: false,
    half: false,
    turn: 0,
    tilt: TILT,
    from: 0,
    // The move to start with, once.
    next: null as Move | null,
    playing: false,
    wake() {},
  });

  const leave = useRef(() => {
    setInside(false);
    setHalf(false);
    setHigh(false);
    setMove(null);
    setPaused(false);
  });

  useEffect(() => {
    const root = section.current;
    const surface = canvas.current;
    const handle = sun.current;
    const figure = person.current;
    if (!root || !surface || !handle || !figure || plain) return;
    const stop = new AbortController();
    const { signal } = stop;
    let renderer: DayRenderer | null = null;
    let frame: number | null = null;
    let [width, height] = [0, 0];
    // How far along the whole way, day and dive.
    let target = reduced ? MORNING * DAY : 0;
    let way = target;
    let time = way / DAY;
    let dive = 0;
    let ember = 0;
    let eyes = 0;
    let back = 0;
    let climb = 0;
    let touch = 0;
    const who = createWanderer();
    let print: ReturnType<typeof createPrints> | null = null;
    let turn = 0;
    let tilt = TILT;
    let before = 0;
    let visible = true;
    let stale = true;
    // Slow machines get fewer pixels while the sun moves.
    let share = 1;
    let slow = 0;
    let drawn = 0;

    const style = getComputedStyle(document.documentElement);
    const brand = (name: string) => style.getPropertyValue(name).trim();
    const day = createDay({
      cream: brand('--color-landing-bg'),
      card: brand('--color-card-bg'),
      accent: brand('--color-accent'),
      charcoal: brand('--color-about-bg'),
    });

    const view = () =>
      day(
        { time, dive, ember, eyes, half: back, turn, tilt, who, climb, touch },
        width || 1,
        height || 1,
      );
    let now = view();

    const track = () => root.offsetHeight - surface.clientHeight;
    const read = () => {
      if (reduced) return;
      const past = -root.getBoundingClientRect().top / Math.max(1, track());
      target = Math.min(1, Math.max(0, past));
    };

    const paint = (scale: number, fine: boolean) => {
      if (!renderer) return;
      const full = Math.min(
        window.devicePixelRatio || 1,
        1.5,
        Math.sqrt(2.6e6 / (width * height)),
      );
      if (drawn !== full * scale) {
        drawn = full * scale;
        renderer.resize(width, height, drawn);
      }
      renderer.draw(now, fine);
    };

    // Writing the same value again would still wake whoever watches it.
    const tell = (name: string, value: string) => {
      if (root.dataset[name] !== value) root.dataset[name] = value;
    };
    const place = () => {
      now = view();
      const [x, y] = sunAt(time, width, height);
      handle.inert = dive > 0.1 || eyes > 0;
      const { x: across, y: ahead, tall } = PERSON;
      const [ex, ey, ez] = now.eye;
      const spot = project(
        now,
        [across - ex, ahead - ey, tall / 2 - ez],
        width,
        height,
      );
      figure.hidden = !spot || dive > 0.12 || eyes > 0;
      if (spot) {
        figure.style.setProperty('--tall', `${tall * spot[2]}px`);
        figure.style.translate = `${spot[0]}px ${spot[1]}px`;
      }
      handle.style.translate = `${x}px ${y}px`;
      handle.setAttribute('aria-valuenow', String(Math.round(time * 100)));
      handle.setAttribute('aria-valuetext', describe(time));
      tell(
        'tone',
        time > 0.82 && (dive < 0.8 || eyes > 0.5) ? 'dark' : 'light',
      );
      tell(
        'letter',
        near(time, MORNING) ? 'x' : near(time, EVENING) ? 's' : '',
      );
      root.toggleAttribute('data-moved', time > 0.05);
      tell('person', eyes === 0 ? '' : who.climbing ? 'climbs' : 'stands');
    };

    const tick = (clock: number) => {
      frame = null;
      const passed = before ? clock - before : 16;
      before = clock;
      // Two slow frames in a row, not one hiccup.
      slow = passed > 26 && passed < 1000 ? slow + 1 : 0;
      if (slow > 1 && share > 0.4) {
        share *= 0.8;
        slow = 0;
      }
      const ease = reduced ? 1 : 1 - Math.exp(-Math.min(passed, 50) / 80);
      way += (target - way) * ease;
      if (Math.abs(target - way) < 0.0003) way = target;
      time = Math.min(1, way / DAY);
      dive = Math.max(0, (way - DAY) / (1 - DAY));
      const spelled = near(time, MORNING) || near(time, EVENING) ? 1 : 0;
      ember += (spelled - ember) * (reduced ? 1 : ease * 0.4);
      if (Math.abs(spelled - ember) < 0.01) ember = spelled;
      const wish = look.current;
      const { on } = wish;
      if (on) {
        if (wish.next) {
          begin(who, wish.next);
          wish.next = null;
        }
        const was = who.climbing;
        for (const mark of wander(who, wish.playing, now, passed / 1000)) {
          print ??= createPrints();
          renderer?.press(print(mark));
        }
        // From behind, one sees him climb.
        if (who.climbing !== was) {
          setHalf(who.climbing);
          setHigh(who.climbing);
        }
        if (wish.playing && !who.plan.length) {
          wish.playing = false;
          setMove(null);
        } else if (
          wish.playing &&
          who.plan[0].kind === 'climb' &&
          !now.settled &&
          way === target
        ) {
          // The stones drift, and won't settle while the day stands still.
          wish.playing = false;
          setPaused(true);
        }
      }
      const { turn: toTurn, tilt: lift } = wish;
      // From behind, he never leaves the top of the picture.
      const toTilt = wish.half
        ? Math.max(-0.05, lift - (lift === TILT ? TILT : AHEAD))
        : lift;
      // An unhurried walk over, a quick glance once there.
      const step = reduced ? 1 : 1 - Math.exp(-Math.min(passed, 50) / 320);
      eyes += ((on ? 1 : 0) - eyes) * step;
      if (Math.abs((on ? 1 : 0) - eyes) < 0.002) eyes = on ? 1 : 0;
      if (!on && eyes === 0 && who.walked) {
        Object.assign(who, createWanderer());
        print = null;
        renderer?.press(null);
      }
      const settle = (from: number, to: number) => {
        const next = from + (to - from) * (reduced ? 1 : step * 1.3);
        return Math.abs(to - next) < 0.002 ? to : next;
      };
      back = settle(back, wish.half ? 1 : 0);
      climb = settle(climb, who.climbing ? 1 : 0);
      const red = on && touchesRed(who) ? 1 : 0;
      touch = settle(touch, red);
      turn += (toTurn - turn) * ease;
      tilt += (toTilt - tilt) * ease;
      if (Math.abs(toTurn - turn) + Math.abs(toTilt - tilt) < 0.001)
        [turn, tilt] = [toTurn, toTilt];
      place();
      const resting =
        way === target &&
        ember === spelled &&
        eyes === (on ? 1 : 0) &&
        back === (wish.half ? 1 : 0) &&
        climb === (who.climbing ? 1 : 0) &&
        touch === red &&
        !wish.playing &&
        !isMoving(who) &&
        turn === toTurn &&
        tilt === toTilt;
      stale = !resting;
      // Sharp again at rest: one slow frame there disturbs nobody.
      paint(resting ? 1 : share, resting && share === 1);
      if (resting) {
        before = 0;
        slow = 0;
        // A hiccup must not blur the scene for good.
        share = Math.min(1, share * 1.25);
      }
      if (!resting) wake();
    };
    const wake = () => {
      if (frame === null && visible && renderer)
        frame = requestAnimationFrame(tick);
    };

    look.current.wake = wake;
    heading.current = () => Math.min(1, target / DAY);
    goTo.current = (next) => {
      const wanted = Math.min(reduced ? LAST_LIGHT : 1, Math.max(0, next));
      if (reduced) {
        target = wanted * DAY;
        wake();
        return;
      }
      const top = root.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: top + wanted * DAY * track(),
        behavior: 'instant',
      });
      read();
      wake();
    };

    settleDown.current = () => {
      if (isSettled(target)) return;
      goTo.current(target < MORNING * DAY ? MORNING : EVENING);
    };

    const measure = () => {
      width = surface.clientWidth;
      height = surface.clientHeight;
      drawn = 0;
      stale = true;
      read();
      wake();
    };
    const sizes = new ResizeObserver(measure);
    const sight = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && stale) wake();
      if (!visible) leave.current();
    });

    const start = async () => {
      const [{ createDayRenderer }, { getStoneLetters }] = await Promise.all([
        import('./DayRenderer'),
        import('./stone-letters'),
      ]);
      if (signal.aborted) return;
      const letters = getStoneLetters();
      const made = letters && (await createDayRenderer(surface, letters));
      if (signal.aborted) return made?.destroy();
      if (!made) return setPlain(true);
      renderer = made;
      [width, height] = [surface.clientWidth, surface.clientHeight];
      read();
      // Coming back to the middle of the page: no race through the day.
      way = target;
      sizes.observe(surface);
      sight.observe(root);
      root.toggleAttribute('data-ready', true);
      wake();
    };
    start().catch(() => !signal.aborted && setPlain(true));

    addEventListener(
      'scroll',
      () => {
        read();
        if (way !== target) wake();
      },
      { passive: true, signal },
    );
    surface.addEventListener('webglcontextlost', () => setPlain(true), {
      signal,
    });
    return () => {
      stop.abort();
      if (frame !== null) cancelAnimationFrame(frame);
      sizes.disconnect();
      sight.disconnect();
      renderer?.destroy();
      goTo.current = () => {};
    };
  }, [reduced, plain]);

  // Over to the person, and back.
  useEffect(() => {
    const { current: view } = look;
    view.on = inside;
    view.playing = false;
    view.next = null;
    if (inside) {
      view.turn = 0;
      view.tilt = TILT;
      goBack.current?.focus({ preventScroll: true });
    }
    view.wake();
    if (!inside) return;
    const press = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') leave.current();
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, [inside]);
  useEffect(() => {
    look.current.half = half;
    look.current.wake();
  }, [half]);

  const comeBack = () => {
    leave.current();
    // Hidden until the eye is back; then it takes the focus again.
    canvas.current?.parentElement?.focus({ preventScroll: true });
  };
  const play = (next: Move) => {
    const { current: view } = look;
    const again = next === move;
    view.playing = again ? paused : true;
    if (!again) {
      view.next = next;
      [view.turn, view.tilt] = [0, AHEAD];
    }
    setMove(next);
    setPaused(!view.playing);
    // He can only climb while the stones lie still: let the day go on, or back.
    if (view.playing && (next === 'climb' || high)) settleDown.current();
    view.wake();
  };
  // A mouse looks where it points; a finger pulls the view round. While he moves,
  // a mouse has to pull too: on its way from the button it would look about.
  const glance = (event: PointerEvent<HTMLDivElement>) => {
    const { current: view } = look;
    const { clientWidth: w, clientHeight: h } = event.currentTarget;
    const x = event.clientX / w;
    if (event.pointerType === 'mouse' && !view.playing) {
      view.turn = (x - 0.5) * 3.4;
      view.tilt = AHEAD + 0.25 + clamp(0.5 - event.clientY / h, 0.5) * 1.5;
    } else if (event.buttons) {
      view.turn -= (x - view.from) * 2.4;
      view.from = x;
    }
    view.wake();
  };

  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    held.current = event.clientX - box.left - box.width / 2;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (held.current === null || !canvas.current) return;
    goTo.current(
      timeAt(event.clientX - held.current, canvas.current.clientWidth),
    );
  };
  const release = () => {
    held.current = null;
  };
  const steer = (event: KeyboardEvent) => {
    const now = heading.current();
    const next = {
      ArrowRight: now + STEP,
      ArrowUp: now + STEP,
      ArrowLeft: now - STEP,
      ArrowDown: now - STEP,
      PageUp: now + STEP * 5,
      PageDown: now - STEP * 5,
      Home: 0,
      End: 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    goTo.current(next);
  };

  return (
    <section
      ref={section}
      className={styles.day}
      data-surface
      data-tone="light"
      data-plain={plain || undefined}
      data-inside={inside || undefined}
      aria-label="A day in the sand"
    >
      <div className={styles.intro} inert={inside}>
        {children}
      </div>
      <div className={styles.stage} tabIndex={-1}>
        <canvas
          // A lost or refused context stays with its canvas.
          key={String(reduced)}
          ref={canvas}
          className={styles.canvas}
          aria-hidden="true"
        />
        <h2 className={styles.warm}>
          Warm,
          <br />
          never loud.
        </h2>
        <h2 className={styles.calm}>
          Calm,
          <br />
          with room
          <br />
          to play.
        </h2>
        {!plain && (
          <div
            ref={sun}
            className={styles.sun}
            role="slider"
            tabIndex={0}
            aria-label="Move the sun"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={0}
            aria-valuetext="Sunrise"
            onPointerDown={press}
            onMouseDown={(event) => {
              // Or the browser drags the link that scrolls in under the sun.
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
        )}
        {!plain && (
          <button
            ref={person}
            type="button"
            className={styles.person}
            aria-label="Be this person: look round, walk and climb"
            hidden
            onClick={() => setInside(true)}
          >
            <Eye size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
        {inside && (
          <>
            <div
              className={styles.look}
              onPointerDown={(event) => {
                look.current.from =
                  event.clientX / event.currentTarget.clientWidth;
              }}
              onPointerMove={glance}
            />
            <div className={styles.tools}>
              <button
                ref={goBack}
                type="button"
                className="projects-button"
                onClick={comeBack}
              >
                <ArrowLeft size={20} strokeWidth={2} aria-hidden="true" />
                Go back
              </button>
              <button
                type="button"
                className="projects-button"
                onClick={() => setHalf((was) => !was)}
              >
                {half ? (
                  <ZoomIn size={20} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <ZoomOut size={20} strokeWidth={2} aria-hidden="true" />
                )}
                {half ? 'Zoom in' : 'Zoom out'}
              </button>
            </div>
            <div className={styles.moves} role="group" aria-label="His moves">
              {MOVES.map(([name, label, Icon]) => {
                const mine = move === name;
                const Shown = !mine ? Icon : paused ? Play : Pause;
                return (
                  <button
                    key={name}
                    type="button"
                    data-playing={mine || undefined}
                    onClick={() => play(name)}
                  >
                    <Shown size={20} strokeWidth={2} aria-hidden="true" />
                    {mine
                      ? paused
                        ? 'Go on'
                        : 'Pause'
                      : name === 'climb' && high
                        ? 'Down'
                        : label}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
