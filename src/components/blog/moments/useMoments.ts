import { useEffect, useState } from 'react';
import { createClient } from '@/lib/blog/supabase/client';
import type { Moment } from '@/types/post';

function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** The latest photos in random order; null while they load. */
export function useMoments(): Moment[] | null {
  const [moments, setMoments] = useState<Moment[] | null>(null);

  useEffect(() => {
    async function fetchMoments() {
      const { data } = await createClient()
        .from('pictures')
        .select('id, url, caption, location, date_taken')
        .order('date_taken', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(12);

      const photos = (data ?? []).flatMap((picture) =>
        picture.url
          ? {
              id: picture.id,
              image: picture.url,
              title: picture.caption?.trim() || 'Untitled moment',
              location: picture.location || '',
              date: picture.date_taken
                ? new Date(picture.date_taken).toLocaleDateString('en-US', {
                    timeZone: 'UTC',
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })
                : '',
            }
          : [],
      );
      setMoments(shuffled(photos));
    }

    // Phones mount the desktop panel for a moment while hydrating. Waiting a
    // tick lets that copy leave without asking for photos.
    const timer = setTimeout(fetchMoments);
    return () => clearTimeout(timer);
  }, []);

  return moments;
}
