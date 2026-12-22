import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { Work } from '@/lib/projects';
import { ProjectArt } from './ProjectArt';

export interface ProjectBannerProps {
  project: Work;
}

// "Next project", at the end of every project page.
export function ProjectBanner({ project }: ProjectBannerProps) {
  return (
    <Link
      href={`/projects/${project.slug}`}
      className="projects-banner"
      aria-label={`Next project: ${project.title}`}
    >
      <ProjectArt
        project={project}
        loading="lazy"
        travels={project.caseStudy !== undefined}
      />
      <span className="projects-banner__copy">
        <span className="projects-banner__title">
          {project.title}
          <span>.</span>
        </span>
        <span className="projects-banner__tagline">{project.tagline}</span>
        <span className="projects-banner__action">
          Next project
          <ArrowRight size={24} strokeWidth={1.5} aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
