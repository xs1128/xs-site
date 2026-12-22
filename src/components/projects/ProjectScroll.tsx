'use client';

import { useEffect } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

export function ProjectScroll() {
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
      // Lenis forgets this timer, which puts its class back on <html>.
      clearTimeout(scroll?.['_resetVelocityTimeout'] ?? undefined);
      scroll = undefined;
    };

    const configure = () => {
      stop();
      if (preference.matches) return;

      scroll = new Lenis({
        autoResize: false,
        lerp: 0.16,
        smoothWheel: true,
        syncTouch: false,
        overscroll: false,
        anchors: true,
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
  }, []);

  return null;
}
