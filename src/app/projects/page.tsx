import type { Metadata } from 'next';
import { ProjectsGallery } from '@/components/projects/ProjectsGallery';
import { GalleryScroll } from '@/components/projects/GalleryScroll';
import { ProjectNavigation } from '@/components/projects/ProjectNavigation';
import { shareMetadata } from '@/lib/share-metadata';
import styles from '@/components/projects/projects.module.css';

export const metadata: Metadata = {
  title: 'Projects',
  description:
    'Useful builds, playful details, and interactive experiments by Xinsheng Ooi. Explore the projects and play with the possibilities.',
  ...shareMetadata({
    title: 'Projects',
    description:
      'Useful builds, playful details, and interactive experiments by Xinsheng Ooi.',
    path: '/projects',
    image: { url: '/projects/gallery-hero.webp', width: 1672, height: 941 },
  }),
};

export default function ProjectsPage() {
  return (
    <main className={styles.page}>
      <GalleryScroll />
      <ProjectNavigation appearance="dark" />
      <ProjectsGallery />
    </main>
  );
}
