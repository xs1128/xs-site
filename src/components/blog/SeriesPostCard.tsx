import Link from 'next/link';
import type { SeriesPost } from '@/types/post';
import { formatDate } from '@/lib/blog/utils/post';
import { useState, useEffect } from 'react';
import styles from './series-post-card.module.css';

interface SeriesPostCardProps {
  post: SeriesPost;
}

export default function SeriesPostCard({ post }: SeriesPostCardProps) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const hasImage = Boolean(post.featured_image);

  useEffect(() => {
    if (hasImage) {
      const img = new Image();
      img.src = post.featured_image!;
      // A broken image must not shimmer forever.
      img.onload = img.onerror = () => setImageLoaded(true);
    }
  }, [hasImage, post.featured_image]);

  const cardStyle: React.CSSProperties = {
    background: 'linear-gradient(to bottom, #3E454C 0%, #3A4047 100%)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '8px',
    transition: 'transform 0.3s ease, border-color 0.3s ease',
    display: 'block',
    overflow: 'hidden',
    position: 'relative',
  };

  return (
    <Link
      href={`/blog/posts/${post.slug}`}
      style={{ textDecoration: 'none', display: 'block' }}
    >
      <div
        className={styles.card}
        style={cardStyle}
        onMouseEnter={(e) => {
          const card = e.currentTarget;
          card.style.transform = 'translateY(-2px)';
          card.style.borderColor = 'var(--color-accent)';
        }}
        onMouseLeave={(e) => {
          const card = e.currentTarget;
          card.style.transform = 'translateY(0)';
          card.style.borderColor = 'rgba(255, 255, 255, 0.1)';
        }}
      >
        <div className={styles.content}>
          {hasImage && (
            <div className={styles.media}>
              <div
                className={styles.image}
                style={{ backgroundImage: `url(${post.featured_image})` }}
              />
              {!imageLoaded && <div className={styles.skeleton} />}
            </div>
          )}
          <div className={styles.text}>
            <h2 className={styles.title}>{post.title}</h2>
            <div className={styles.meta}>
              <span>{formatDate(post.date)}</span>
              {post.read_time && (
                <>
                  <span>•</span>
                  <span>{post.read_time} min read</span>
                </>
              )}
            </div>
            {post.summary && <p className={styles.excerpt}>{post.summary}</p>}
          </div>
        </div>
      </div>
    </Link>
  );
}
