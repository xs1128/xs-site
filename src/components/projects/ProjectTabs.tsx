'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { setLastProject } from '@/lib/last-project';
import { works } from '@/lib/projects';

export interface ProjectTabsProps {
  current: string;
}

// Pinned on every project page: any project is one click away.
export function ProjectTabs({ current }: ProjectTabsProps) {
  useEffect(() => setLastProject(current), [current]);
  return (
    <nav className="projects-tabs" aria-label="All projects">
      {works.map((work) => (
        <Link
          key={work.slug}
          href={`/projects/${work.slug}`}
          aria-current={work.slug === current ? 'page' : undefined}
        >
          {work.title}
        </Link>
      ))}
    </nav>
  );
}
