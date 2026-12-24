'use client';

import { useEffect } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

export interface ProjectScrollProps {
  anchors?: boolean;
  lerp?: number;
}

export function ProjectScroll({
  anchors = true,
  lerp = 0.16,
}: ProjectScrollProps) {
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let scroll: Lenis | undefined;
    let frame: number | null = null;

    const tick = (time: number) => {
      frame = null;
      if (!scroll) return;
      scroll.raf(time);
      if (scroll.isScrolling === 'smooth') frame = requestAnimationFrame(tick);
    };

    // autoRaf never stops, so run frames only while a scroll is easing.
    const wake = () => {
      if (frame !== null || !scroll) return;
      frame = requestAnimationFrame((time) => {
        // Count the idle gap as one frame, or the first step jumps.
        if (scroll) scroll.time = time - 1000 / 60;
        tick(time);
      });
    };

    const syncScrollLock = () => {
      if (document.body.style.overflow === 'hidden') {
        scroll?.stop();
      } else {
        scroll?.start();
      }
    };

    const stop = () => {
      scroll?.destroy();
      clearTimeout(scroll?.['_resetVelocityTimeout'] ?? undefined);
      scroll = undefined;
    };

    const configure = () => {
      stop();
      if (preference.matches) return;

      scroll = new Lenis({
        autoResize: false,
        lerp,
        smoothWheel: true,
        syncTouch: false,
        overscroll: false,
        anchors,
        stopInertiaOnNavigate: true,
      });
      scroll.on('virtual-scroll', wake);
      syncScrollLock();
    };

    const resize = () => scroll?.resize();
    const sizeObserver = new ResizeObserver(resize);
    const main = document.querySelector('main');
    if (main) sizeObserver.observe(main);
    window.addEventListener('resize', resize);
    // Lenis eases anchor clicks too.
    window.addEventListener('click', wake);
    const lockObserver = new MutationObserver(syncScrollLock);
    lockObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['style'],
    });
    configure();
    preference.addEventListener('change', configure);
    return () => {
      preference.removeEventListener('change', configure);
      window.removeEventListener('resize', resize);
      window.removeEventListener('click', wake);
      if (frame !== null) cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      lockObserver.disconnect();
      stop();
    };
  }, [anchors, lerp]);

  return null;
}
