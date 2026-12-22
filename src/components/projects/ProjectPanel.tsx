import { ArrowUpRight } from 'lucide-react';
import type { Project } from '@/lib/projects';
import { ProjectScene } from './ProjectScene';
import { HomelabStatus } from './HomelabStatus';
import { MacMiniArtwork } from './MacMiniArtwork';
import { SiteArtwork } from './SiteArtwork';
import styles from './projects.module.css';

export interface ProjectPanelProps {
  project: Project;
}

export function ProjectPanel({ project }: ProjectPanelProps) {
  const headingId = `project-${project.slug}`;
  const chapter = project.chapter;

  return (
    <>
      <ProjectScene
        key={chapter.slug}
        kind={chapter.slug}
        labelledBy={`${headingId}-${chapter.slug}`}
        artwork={
          project.slug === 'homelab' ? (
            <MacMiniArtwork alt={chapter.alt} />
          ) : (
            <SiteArtwork alt={chapter.alt} />
          )
        }
        caption={
          <figcaption className={styles.storyCaption}>
            <h2
              id={`${headingId}-${chapter.slug}`}
              className={styles.storyTitle}
            >
              {chapter.title}
              <br />
              <span>{chapter.emphasis}</span>
            </h2>
            <p>{chapter.description}</p>
          </figcaption>
        }
      />
      {project.slug === 'homelab' && <HomelabStatus />}
      <section
        className={styles.ending}
        aria-labelledby={`${headingId}-ending`}
      >
        <h2 id={`${headingId}-ending`}>
          {project.ending.title}
          <br />
          <span>{project.ending.emphasis}</span>
        </h2>
        <div className={styles.endingDetails}>
          {project.ending.body && <p>{project.ending.body}</p>}
          <a
            className={styles.visitLink}
            href={project.ending.linkUrl}
            {...(project.ending.linkUrl.startsWith('/')
              ? {}
              : { target: '_blank', rel: 'noopener noreferrer' })}
          >
            <span className="hover-underline">{project.ending.linkLabel}</span>
            <ArrowUpRight size={28} aria-hidden="true" />
          </a>
        </div>
      </section>
    </>
  );
}
