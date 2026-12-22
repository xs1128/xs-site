import type { LogoName } from './logos';

export interface CaseStudy {
  problem: string;
  highlights: readonly string[];
  // The headline also shows on the gallery panel.
  result: { headline: string; body: string };
  // Shown as logos.
  stack: readonly LogoName[];
}

export interface Work {
  slug: string;
  title: string;
  // One line for the gallery panel.
  tagline: string;
  description: string;
  // Client-style work only. Without one, the project is a showcase: few
  // words, and a page that opens on its drawing.
  caseStudy?: CaseStudy;
  repositoryUrl?: string;
  liveUrl: string;
  liveLabel?: string;
  // Instagram handle.
  instagram?: string;
  cover: { src: string; alt: string; width: number; height: number };
  // The gallery panel's background.
  tone: 'dark' | 'light';
}

export interface Project extends Work {
  repositoryUrl: string;
  chapter: {
    slug: 'access' | 'layers';
    title: string;
    emphasis: string;
    description: string;
    alt: string;
  };
  ending: {
    title: string;
    emphasis: string;
    body?: string;
    linkLabel: string;
    linkUrl: string;
  };
}

export const projects: readonly Project[] = [
  {
    slug: 'homelab',
    title: 'Homelab',
    tagline: 'My own cloud, on one Mac mini.',
    description:
      'A Mac mini at home that runs my own apps: photos, documents, and developer tools.',
    caseStudy: {
      problem:
        'I wanted to own my photos and files instead of relying on other platforms. My laptop ran hot when I tried to host everything on it.',
      highlights: [
        'Moved my apps to a dedicated Mac mini, set up with Docker Compose files.',
        'Put Traefik in front of them, and kept the private ones behind Tailscale.',
        'Track memory, storage, and power in Prometheus and Grafana.',
      ],
      result: {
        headline: '18 services',
        body: 'On one small machine, in December 2026. Its live status, uptime, and response times are public.',
      },
      stack: ['Docker', 'Traefik', 'Tailscale', 'Prometheus', 'Grafana'],
    },
    repositoryUrl: 'https://github.com/xs1128/xs-homelab',
    liveUrl: 'https://homelab.xsooi.com/',
    cover: {
      src: '/projects/homelab-cover.webp',
      alt: 'A silver Mac mini floats above a stone plinth in a sunlit architectural room.',
      width: 1672,
      height: 941,
    },
    tone: 'dark',
    chapter: {
      slug: 'access',
      title: 'At home.',
      emphasis: 'Even when I’m not.',
      description:
        'Some apps are open on the web. My private ones use Tailscale, like a special key that lets my own devices reach them from anywhere.',
      alt: 'A Mac mini opens into layers showing its cooling fan, logic board, and power supply, beside a lock and a phone with a check mark.',
    },
    ending: {
      title: 'My own little',
      emphasis: 'corner of the internet.',
      body: 'That’s a homelab: a place to run things myself, try new ideas, and learn how it all works. This one happens to fit on my desk.',
      linkLabel: 'Explore the homelab',
      linkUrl: 'https://homelab.xsooi.com/',
    },
  },
  {
    slug: 'portfolio',
    title: 'Portfolio & Blog',
    tagline: 'Two sites merged into one.',
    description:
      'One site with two jobs: an introduction to me, and a notebook where I write about what I build.',
    repositoryUrl: 'https://github.com/xs1128/site',
    liveUrl: '/',
    liveLabel: 'Visit the site',
    cover: {
      src: '/projects/portfolio-artwork.webp',
      alt: 'Floating ivory and glass interface panels with an orange sphere in a charcoal studio.',
      width: 1024,
      height: 1536,
    },
    tone: 'dark',
    chapter: {
      slug: 'layers',
      title: 'One site.',
      emphasis: 'Two front doors.',
      description:
        'Under the front page: about me, a contact ring, and the blog.',
      alt: 'An isometric web page lifts apart into layers: the name on the front page, three numbered pillars, a ring of contact text, a blog page with a cube, and an engine slab. A dashed line runs from an admin card to the blog layer.',
    },
    ending: {
      title: 'Built to show the work,',
      emphasis: 'and to write it down.',
      linkLabel: 'Read the blog',
      linkUrl: '/blog',
    },
  },
];

const [homelab, site] = projects;

// Hand-copied from the public profile; update `asOf` with the numbers.
const confession = {
  followers: '2,340',
  posts: '728',
  asOf: 'December 2026',
};

export const works: readonly Work[] = [
  homelab,
  {
    slug: 'nthu-confession',
    title: 'NTHU Confession',
    tagline: 'Anonymous stories from NTHU students.',
    description:
      'An Instagram page where NTHU students share stories, thoughts, and confessions anonymously.',
    caseStudy: {
      problem:
        'Students needed a calm place to share something personal without showing who they are.',
      highlights: [
        'Built the anonymous form that feeds the page, in English and Mandarin.',
        'Built a separate interface to review submissions.',
        'Every submission is reviewed before it is published.',
      ],
      result: {
        headline: `${confession.followers} followers`,
        body: `And ${confession.posts} posts on Instagram, as of ${confession.asOf}.`,
      },
      stack: ['React', 'Vite', 'Supabase', 'i18next'],
    },
    liveUrl: 'https://confession.sloppylabs.com/',
    liveLabel: 'Submit a confession',
    instagram: 'nthu_confession',
    cover: {
      src: '/projects/confession-favicon.webp',
      alt: 'The NTHU Confession favicon: a panda and a dog sharing a hug beside a lake.',
      width: 964,
      height: 952,
    },
    tone: 'light',
  },
  site,
];
