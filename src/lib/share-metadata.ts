import type { Metadata } from 'next';

export interface ShareCard {
  title: string;
  description: string;
  path: string;
  image: { url: string; width: number; height: number; alt?: string };
}

// Next merges metadata shallowly: a page that sets only some openGraph fields
// loses the rest, and one that skips twitter shows the home page's card.
export function shareMetadata({
  title,
  description,
  path,
  image,
}: ShareCard): Pick<Metadata, 'alternates' | 'openGraph' | 'twitter'> {
  const fullTitle = `${title} | Xinsheng Ooi`;
  return {
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: 'Xinsheng Ooi - DevOps Engineer',
      locale: 'en_US',
      type: 'website',
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      creator: '@xs1128',
      images: [image],
    },
  };
}
