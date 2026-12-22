import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { projects, works } from '@/lib/projects';
import { shareMetadata } from '@/lib/share-metadata';
import { ContactCallout } from '@/components/projects/ContactCallout';
import { DesignConcepts } from '@/components/projects/DesignConcepts';
import { ProjectBanner } from '@/components/projects/ProjectBanner';
import { ProjectPanel } from '@/components/projects/ProjectPanel';
import { WorkDetails, WorkLinks } from '@/components/projects/WorkDetails';
import { ProjectNavigation } from '@/components/projects/ProjectNavigation';
import { ProjectTabs } from '@/components/projects/ProjectTabs';
import { ProjectScroll } from '@/components/projects/ProjectScroll';
import styles from '@/components/projects/projects.module.css';

// Every project is prebuilt; any other slug is a 404 without a render.
export const dynamicParams = false;

export function generateStaticParams() {
  return works.map((project) => ({ slug: project.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const project = works.find((item) => item.slug === slug);
  if (!project) return {};
  return {
    title: project.title,
    description: project.description,
    ...shareMetadata({
      title: project.title,
      description: project.description,
      path: `/projects/${slug}`,
      image: {
        url: project.cover.src,
        width: project.cover.width,
        height: project.cover.height,
        alt: project.cover.alt,
      },
    }),
  };
}

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = works.find((item) => item.slug === slug);
  if (!project) notFound();
  const story = projects.find((item) => item.slug === slug);
  const next = works[(works.indexOf(project) + 1) % works.length];
  const { caseStudy } = project;
  return (
    <main className={styles.page}>
      <ProjectScroll />
      <ProjectNavigation
        current={slug}
        appearance={caseStudy ? 'dark' : 'paper'}
      />
      <ProjectTabs current={slug} />
      <div className="projects-detail">
        {caseStudy ? (
          <WorkDetails work={project} caseStudy={caseStudy} />
        ) : (
          <>
            <header className="projects-showcase">
              <h1 className="projects-detail__title">{project.title}</h1>
              <WorkLinks work={project} />
            </header>
            <DesignConcepts />
          </>
        )}
        {story && (
          <div className="projects-detail__story">
            <ProjectPanel project={story} />
          </div>
        )}
        <div className="projects-detail__end">
          <ProjectBanner project={next} />
          <ContactCallout />
        </div>
      </div>
    </main>
  );
}
