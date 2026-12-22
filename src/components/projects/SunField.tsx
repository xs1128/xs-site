'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const [CX, CY] = [600, 300];
const YELLOW = '#f3cf6b';
const CHARCOAL = '#24272a';
const PAPER = '#f2e9d8';
const REACH = 1500;
// Starts on a note so first-time visitors see what the beam does.
const REST = -90;

const wedge = (half: number) => {
  const rad = (half * Math.PI) / 180;
  const y = (REACH * Math.sin(rad)).toFixed(1);
  const x = (REACH * Math.cos(rad)).toFixed(1);
  return `M0 0L${x} -${y}L${x} ${y}Z`;
};
const rays = Array.from({ length: 20 }, (_, i) => i * 18);

// Phones crop the sides, so every note stays within x 310 to 890.
const notes: {
  text: string;
  at: [number, number];
  tilt: number;
  size: number;
}[] = [
  // Centred over the sun: the resting beam shows it whole.
  { text: 'Based in Hsinchu, Taiwan', at: [600, 62], tilt: -2, size: 22 },
  { text: 'My Mac mini never sleeps', at: [745, 440], tilt: -2, size: 21 },
  { text: 'Japanese: passed N5, now on N4', at: [640, 515], tilt: 2, size: 20 },
  { text: 'You found the sun. ☀️', at: [600, 575], tilt: -1, size: 19 },
  { text: 'I wish to sleep 9 hours/day', at: [455, 440], tilt: 4, size: 20 },
  { text: 'Say hi: hi@xsooi.com', at: [425, 215], tilt: -3, size: 19 },
];

// A fixed sun whose beam follows the pointer and lights hidden notes.
// The beam turns on the compositor; its notes counter-turn to stay put.
export function SunField() {
  const frame = useRef<HTMLDivElement>(null);
  const beam = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  // Read live, so flipping the preference never restarts a sweep midway.
  const still = useRef(reducedMotion);
  useEffect(() => {
    still.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const area = frame.current;
    const light = beam.current;
    const notes = light?.firstElementChild as HTMLElement | null;
    if (!area || !light || !notes) return;
    let angle = REST;
    let target = REST;
    let raf: number | null = null;

    const step = () => {
      raf = null;
      // Turn the short way round.
      const gap = ((((target - angle) % 360) + 540) % 360) - 180;
      angle = still.current ? target : angle + gap * 0.12;
      light.style.transform = `rotate(${angle}deg)`;
      notes.style.transform = `rotate(${-angle}deg)`;
      if (Math.abs(gap) > 0.1 && !still.current)
        raf = requestAnimationFrame(step);
    };

    const aim = (event: PointerEvent) => {
      const box = area.getBoundingClientRect();
      target =
        (Math.atan2(
          event.clientY - box.top - box.height / 2,
          event.clientX - box.left - box.width / 2,
        ) *
          180) /
        Math.PI;
      if (raf === null) raf = requestAnimationFrame(step);
    };

    area.addEventListener('pointermove', aim);
    area.addEventListener('pointerdown', aim);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
      area.removeEventListener('pointermove', aim);
      area.removeEventListener('pointerdown', aim);
    };
  }, []);

  return (
    <section
      id="made-to-play"
      className="projects-sun"
      aria-labelledby="sun-title"
    >
      <h2 id="sun-title">Made to play.</h2>
      <div ref={frame} className="projects-sun__frame">
        <svg
          viewBox="0 0 1200 600"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <g fill={YELLOW} opacity=".05" transform={`translate(${CX} ${CY})`}>
            {rays.map((turn) => (
              <path key={turn} d={wedge(4.5)} transform={`rotate(${turn})`} />
            ))}
          </g>
        </svg>
        <div
          ref={beam}
          className="projects-sun__beam"
          data-beam=""
          style={{ transform: `rotate(${REST}deg)` }}
        >
          <div
            className="projects-sun__notes"
            style={{ transform: `rotate(${-REST}deg)` }}
          >
            <svg
              viewBox="0 0 1200 600"
              fill={PAPER}
              textAnchor="middle"
              aria-hidden="true"
              style={{ fontFamily: 'var(--font-hubot-sans), sans-serif' }}
            >
              {notes.map(({ text, at: [x, y], tilt, size }) => (
                <text
                  key={text}
                  x={x}
                  y={y}
                  fontSize={size}
                  transform={`rotate(${tilt} ${x} ${y})`}
                >
                  {text}
                </text>
              ))}
            </svg>
          </div>
        </div>
        <svg
          viewBox="0 0 1200 600"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <circle cx={CX} cy={CY} r="96" fill={YELLOW} />
          <circle
            cx={CX}
            cy={CY}
            r="82"
            fill="none"
            stroke={CHARCOAL}
            strokeWidth="1.6"
            opacity=".5"
          />
        </svg>
      </div>
    </section>
  );
}
