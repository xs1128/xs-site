'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { works } from '@/lib/projects';
import { ProjectArt } from './ProjectArt';

const markId = (slug: string) => `work-${slug}`;
const timeline = (slug: string) => `--${markId(slug)}`;

const slowAtEachEnd = (turn: number) => {
  const part = turn % 1;
  return turn - part + part * part * (3 - 2 * part);
};

const show = (slug: string) =>
  document.getElementById(markId(slug))?.scrollIntoView();

export function WorkReel() {
  const reelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reel = reelRef.current;
    const second = document.getElementById(markId(works[1].slug));
    if (!reel || !second || CSS.supports('animation-timeline: view()')) return;
    let frame: number | null = null;
    const follow = () => {
      frame = null;
      const turn = -reel.getBoundingClientRect().top / second.offsetTop;
      const at = Math.max(0, Math.min(works.length - 1, turn));
      reel.style.setProperty('--turn', `${slowAtEachEnd(at)}`);
    };
    const schedule = () => {
      frame ??= requestAnimationFrame(follow);
    };
    follow();
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
    };
  }, []);

  return (
    <div
      ref={reelRef}
      className="projects-reel"
      style={
        {
          '--count': works.length,
          timelineScope: works.map((work) => timeline(work.slug)).join(', '),
        } as CSSProperties
      }
    >
      {works.map((work, i) => (
        <span
          key={work.slug}
          id={markId(work.slug)}
          className="projects-reel__mark"
          style={
            {
              '--at': i,
              viewTimelineName: timeline(work.slug),
            } as CSSProperties
          }
        />
      ))}
      <div className="projects-reel__stage">
        <div className="projects-reel__track">
          {works.map((work, i) => {
            const id = (part: string) => `${part}-${work.slug}`;
            const { caseStudy } = work;
            return (
              <div
                key={work.slug}
                className="projects-panel"
                data-work={work.slug}
                data-tone={work.tone}
                style={
                  {
                    '--at': i,
                    '--timeline': timeline(work.slug),
                  } as CSSProperties
                }
              >
                <h3>
                  <Link
                    href={`/projects/${work.slug}`}
                    className="projects-panel__link"
                    aria-label={`Explore ${work.title}`}
                    aria-describedby={`${id('tagline')}${caseStudy ? ` ${id('result')}` : ''}`}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(':focus-visible'))
                        show(work.slug);
                    }}
                  >
                    <ProjectArt
                      project={work}
                      fetchPriority="low"
                      travels={caseStudy !== undefined}
                    />
                    <span className="projects-panel__title">{work.title}</span>
                    <span className="projects-panel__copy">
                      <span id={id('tagline')}>{work.tagline}</span>
                      {caseStudy && (
                        <span
                          id={id('result')}
                          className="projects-panel__result"
                        >
                          {caseStudy.result.headline}
                        </span>
                      )}
                    </span>
                    <span className="projects-panel__action">
                      <span className="projects-panel__arrow">
                        <ArrowRight
                          size={24}
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      </span>
                      View project
                    </span>
                  </Link>
                </h3>
                <div className="projects-panel__index" aria-hidden="true">
                  {works.map((item) => (
                    <button
                      key={item.slug}
                      type="button"
                      tabIndex={-1}
                      data-current={item === work}
                      onClick={() => show(item.slug)}
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
