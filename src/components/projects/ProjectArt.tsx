'use client';

import { useState, ViewTransition } from 'react';
import Image from 'next/image';
import type { Work } from '@/lib/projects';

function artSizes({ width, height }: Work['cover']) {
  const tall = `${Math.round((100 * width) / height)}svh`;
  const full = `max(100vw, ${tall})`;
  return width > height * 1.2
    ? full
    : `(max-width: 640px) ${full}, max(50vw, ${tall})`;
}

export interface ProjectArtProps {
  project: Work;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low';
  travels?: boolean;
}

export function ProjectArt({
  project,
  loading = 'eager',
  fetchPriority,
  travels = true,
}: ProjectArtProps) {
  const [loaded, setLoaded] = useState(false);
  return (
    <ViewTransition
      name={travels ? `project-art-${project.slug}` : undefined}
      share={travels ? 'project-art' : 'none'}
      default="none"
    >
      <span
        className="projects-art"
        data-work={project.slug}
        data-loaded={loaded}
      >
        <Image
          src={project.cover.src}
          alt={project.cover.alt}
          fill
          sizes={artSizes(project.cover)}
          loading={loading}
          fetchPriority={fetchPriority}
          className="projects-art__image"
          onLoad={() => setLoaded(true)}
        />
      </span>
    </ViewTransition>
  );
}
