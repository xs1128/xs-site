'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getLastProject } from '@/lib/last-project';
import { works } from '@/lib/projects';
import { ProjectArt } from './ProjectArt';

// Every project at a glance: names on the left, the chosen one's picture on the
// right. Phones show a small picture in each row instead.
export function WorkIndex() {
  const [active, setActive] = useState(getLastProject);
  return (
    <div className="projects-index">
      {works.map((work) => {
        const id = (part: string) => `${part}-${work.slug}`;
        const { caseStudy } = work;
        return (
          <h3
            key={work.slug}
            className="projects-index__row"
            data-active={active === work.slug}
            data-showcase={!caseStudy}
          >
            <Link
              href={`/projects/${work.slug}`}
              className="projects-index__link"
              aria-label={`Explore ${work.title}`}
              aria-describedby={`${id('tagline')}${caseStudy ? ` ${id('result')}` : ''}`}
              onPointerEnter={() => setActive(work.slug)}
              onFocus={() => setActive(work.slug)}
            >
              {/* Low priority: the list sits below the hero. */}
              <ProjectArt
                project={work}
                fetchPriority="low"
                travels={active === work.slug && caseStudy !== undefined}
              />
              <span className="projects-index__title">
                {work.title}
                <span>.</span>
              </span>
              <span id={id('tagline')} className="projects-index__tagline">
                {work.tagline}
              </span>
              {caseStudy && (
                <span id={id('result')} className="projects-index__result">
                  {caseStudy.result.headline}
                </span>
              )}
              <ArrowRight
                className="projects-index__arrow"
                size={28}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </Link>
          </h3>
        );
      })}
    </div>
  );
}
