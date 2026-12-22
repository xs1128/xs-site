'use client';

import { useEffect, useMemo, useState } from 'react';
import { Vector3 } from 'three';

const MAX_ELEVATION = (19 * Math.PI) / 180;
const AZIMUTH_HALF = (34 * Math.PI) / 180;
const UPDATE_MS = 60_000;

export interface SunState {
  sunPosition: Vector3;
  moonPosition: Vector3;
  /** 1 at noon, 0 at the horizon, -1 at midnight. */
  height: number;
  /** 0 by day, 1 once twilight has gone. */
  night: number;
  daylight: number;
}

function skyVector(elevation: number, swing: number): Vector3 {
  return new Vector3().setFromSphericalCoords(
    1,
    Math.PI / 2 - elevation,
    Math.PI + swing * AZIMUTH_HALF,
  );
}

function computeSun(date: Date): SunState {
  const hours = date.getHours() + date.getMinutes() / 60;
  const isNight = hours < 6 || hours >= 18;
  const t = isNight ? ((hours + 6) % 24) / 12 : (hours - 6) / 12;
  const arc = Math.sin(t * Math.PI);
  const swing = (t - 0.5) * 2;

  if (isNight) {
    // Below the horizon the sun waits where it set, then where it will rise,
    // so twilight glows on the correct side.
    const twilight = Math.min(1, Math.max(0, (arc - 0.04) / 0.36));
    return {
      sunPosition: skyVector(-arc * MAX_ELEVATION, t < 0.5 ? 1 : -1),
      moonPosition: skyVector(arc * MAX_ELEVATION, swing),
      height: -arc,
      night: twilight * twilight * (3 - 2 * twilight),
      daylight: 0,
    };
  }

  return {
    sunPosition: skyVector(arc * MAX_ELEVATION, swing),
    moonPosition: skyVector(-arc * MAX_ELEVATION, swing),
    height: arc,
    night: 0,
    daylight: arc,
  };
}

export function useSunPosition(): SunState {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), UPDATE_MS);
    return () => clearInterval(timer);
  }, []);

  return useMemo(() => computeSun(now), [now]);
}
