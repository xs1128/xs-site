'use client';

import { useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';

const GLIDES =
  '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)';

const ProjectScroll = dynamic(
  () => import('./ProjectScroll').then((module) => module.ProjectScroll),
  { ssr: false },
);

const subscribe = (onChange: () => void) => {
  const query = matchMedia(GLIDES);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

export function GalleryScroll() {
  const glides = useSyncExternalStore(
    subscribe,
    () => matchMedia(GLIDES).matches,
    () => false,
  );
  return glides && <ProjectScroll anchors={false} lerp={0.1} />;
}
