'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Menu } from 'lucide-react';
import { FullScreenNav } from '@/components/navigation/FullScreenNav';

// Coloured surfaces the pinned menu button can sit over: charcoal, unless they
// carry a light tone.
const SURFACES =
  '.projects-hero, .projects-panel, .projects-banner, .projects-detail__hero, .projects-sun__frame, [data-surface]';

export interface ProjectNavigationProps {
  appearance?: 'paper' | 'dark';
  // The project this page shows. Adds the way back to its panel.
  current?: string;
}

export function ProjectNavigation({
  appearance = 'paper',
  current,
}: ProjectNavigationProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const [onLight, setOnLight] = useState(appearance === 'paper');

  // The menu button stays pinned, so it turns light over the dark surfaces.
  // An observer on a root shrunk to the button's centre does no per-frame work.
  useEffect(() => {
    const button = menu.current;
    if (!button) return;
    const surfaces = document.querySelectorAll(SURFACES);
    const under = new Set<Element>();
    let observer: IntersectionObserver | null = null;
    // Pinned panels lie on top of each other: the last one shows.
    const look = () => {
      const top = [...surfaces].findLast((el) => under.has(el));
      setOnLight(!top || top.getAttribute('data-tone') === 'light');
    };
    // The day on the Portfolio & Blog page turns dark while it is pinned.
    const tones = new MutationObserver(look);
    surfaces.forEach((el) =>
      tones.observe(el, { attributeFilter: ['data-tone'] }),
    );
    const watch = () => {
      observer?.disconnect();
      under.clear();
      const box = button.getBoundingClientRect();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      const { clientWidth, clientHeight } = document.documentElement;
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach(({ target, isIntersecting }) =>
            isIntersecting ? under.add(target) : under.delete(target),
          );
          look();
        },
        {
          rootMargin: `${-y}px ${x + 1 - clientWidth}px ${y + 1 - clientHeight}px ${-x}px`,
        },
      );
      surfaces.forEach((el) => observer?.observe(el));
    };
    watch();
    addEventListener('resize', watch);
    return () => {
      observer?.disconnect();
      tones.disconnect();
      removeEventListener('resize', watch);
    };
  }, []);

  return (
    <>
      <nav
        className="projects-nav"
        data-appearance={appearance}
        aria-label="Projects navigation"
      >
        {/* The gallery needs no way back: the menu links to the site. */}
        {current && (
          <Link
            href={`/projects#work-${current}`}
            className="projects-nav__home"
          >
            <ArrowLeft size={20} aria-hidden="true" />
            <span className="projects-nav__label hover-underline">
              All projects
            </span>
          </Link>
        )}
        <div className="projects-nav__actions">
          <a
            href="https://github.com/xs1128"
            target="_blank"
            rel="noopener noreferrer"
            className="projects-nav__github"
            aria-label="GitHub profile (opens in a new tab)"
          >
            <svg
              viewBox="0 0 24 24"
              width="26"
              height="26"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 .8a11.2 11.2 0 0 0-3.54 21.83c.56.1.76-.24.76-.54v-2.08c-3.12.68-3.78-1.32-3.78-1.32-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.63 1.22 3.27.94.1-.73.39-1.22.71-1.5-2.49-.28-5.11-1.25-5.11-5.54 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.08 1.15a10.7 10.7 0 0 1 5.6 0c2.14-1.45 3.08-1.15 3.08-1.15.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3 0 4.3-2.62 5.25-5.12 5.53.4.35.76 1.03.76 2.08v3.07c0 .3.2.65.77.54A11.2 11.2 0 0 0 12 .8Z" />
            </svg>
            <span className="hover-underline">GitHub</span>
          </a>
          <button
            type="button"
            ref={menu}
            className="projects-nav__menu"
            data-tone={onLight ? 'light' : 'dark'}
            aria-label="Open navigation menu"
            aria-expanded={isOpen}
            aria-haspopup="dialog"
            onClick={() => setIsOpen(true)}
          >
            <Menu size={30} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </nav>
      <FullScreenNav
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        homeSections={false}
      />
    </>
  );
}
