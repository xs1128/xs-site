import { ArrowDown, ArrowUpRight } from 'lucide-react';
import type { CaseStudy, Work } from '@/lib/projects';
import { Logo } from './Logo';
import { ProjectArt } from './ProjectArt';

const newTab = { target: '_blank', rel: 'noopener noreferrer' };

export interface WorkLinksProps {
  work: Work;
}

export function WorkLinks({ work }: WorkLinksProps) {
  return (
    <div className="projects-work__links">
      <a
        href={work.liveUrl}
        {...(work.liveUrl.startsWith('/') ? {} : newTab)}
        className="projects-button"
      >
        {work.liveLabel ?? `Visit ${work.title}`}
        <ArrowUpRight size={20} aria-hidden="true" />
      </a>
      {work.instagram && (
        <a
          href={`https://www.instagram.com/${work.instagram}/`}
          {...newTab}
          className="projects-work__icon"
          aria-label={`@${work.instagram} on Instagram (opens in a new tab)`}
        >
          <Logo name="Instagram" size={24} />
        </a>
      )}
      {work.repositoryUrl && (
        <a
          href={work.repositoryUrl}
          {...newTab}
          className="projects-work__icon"
          aria-label={`${work.title} source on GitHub (opens in a new tab)`}
        >
          <Logo name="GitHub" size={24} />
        </a>
      )}
    </div>
  );
}

export interface WorkDetailsProps {
  work: Work;
  caseStudy: CaseStudy;
}

export function WorkDetails({ work, caseStudy }: WorkDetailsProps) {
  return (
    <>
      <header className="projects-detail__hero">
        <ProjectArt project={work} fetchPriority="high" />
        <div className="projects-detail__intro">
          <h1 className="projects-detail__title">{work.title}</h1>
          <p>{work.description}</p>
        </div>
        <a
          href="#details"
          className="projects-detail__more"
          aria-label={`More about ${work.title}`}
        >
          <ArrowDown size={28} strokeWidth={1.5} aria-hidden="true" />
        </a>
      </header>
      <section
        id="details"
        className="projects-work"
        aria-label={`${work.title} details`}
      >
        <div className="projects-work__facts">
          <ul className="projects-work__tools" aria-label="Built with">
            {caseStudy.stack.map((tool) => (
              <li key={tool}>
                <Logo name={tool} size={36} />
                {tool}
              </li>
            ))}
          </ul>
          <WorkLinks work={work} />
        </div>
        <div className="projects-work__case">
          <div>
            <h2>Problem</h2>
            <p>{caseStudy.problem}</p>
          </div>
          <div>
            <h2>What I did</h2>
            <ul>
              {caseStudy.highlights.map((highlight) => (
                <li key={highlight}>{highlight}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Result</h2>
            <p className="projects-work__result">{caseStudy.result.headline}</p>
            <p>{caseStudy.result.body}</p>
          </div>
        </div>
      </section>
    </>
  );
}
