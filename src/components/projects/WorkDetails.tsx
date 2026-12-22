import { ArrowUpRight } from 'lucide-react';
import type { CaseStudy, Work } from '@/lib/projects';
import { ProjectArt } from './ProjectArt';

function ExternalLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      {...(href.startsWith('/')
        ? {}
        : { target: '_blank', rel: 'noopener noreferrer' })}
      className="projects-text-link"
    >
      <span className="hover-underline">{label}</span>
      <ArrowUpRight size={20} aria-hidden="true" />
    </a>
  );
}

export interface WorkLinksProps {
  work: Work;
}

export function WorkLinks({ work }: WorkLinksProps) {
  return (
    <div className="projects-work__links">
      <ExternalLink
        href={work.liveUrl}
        label={work.liveLabel ?? `Visit ${work.title}`}
      />
      {work.instagram && (
        <ExternalLink
          href={`https://www.instagram.com/${work.instagram}/`}
          label={`Follow @${work.instagram}`}
        />
      )}
      {work.repositoryUrl && (
        <ExternalLink href={work.repositoryUrl} label="View source" />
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
          <h1 className="projects-detail__title">
            {work.title}
            <span>.</span>
          </h1>
          <p>{work.description}</p>
        </div>
      </header>
      <section className="projects-work" aria-label={`${work.title} details`}>
        <dl className="projects-work__facts">
          <div>
            <dt>Focus</dt>
            <dd>{caseStudy.category}</dd>
          </div>
          <div>
            <dt>Built with</dt>
            <dd>{caseStudy.stack.join(', ')}</dd>
          </div>
          <div>
            <dt>See it</dt>
            <dd>
              <WorkLinks work={work} />
            </dd>
          </div>
        </dl>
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
