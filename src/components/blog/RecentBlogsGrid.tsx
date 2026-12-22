'use client';

import { useEffect, useState, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { createClient } from '@/lib/blog/supabase/client';
import type { Post } from '@/types/post';
import BlogCard from './BlogCard';
import { SkeletonCard } from '@/components/blog/skeleton';

interface RecentBlogsGridProps {
  isSmallScreen?: boolean;
  /** Sits at the right end of the header. */
  action?: React.ReactNode;
}

// UTC, to match the dates on the post pages.
function formatDate(dateString: string): string {
  return new Date(dateString).toISOString().slice(0, 10);
}

export default function RecentBlogsGrid({
  isSmallScreen = false,
  action,
}: RecentBlogsGridProps) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function fetchPosts() {
      const supabase = createClient();
      const { data } = await supabase
        .from('posts')
        .select('*')
        .not('published_at', 'is', null)
        .order('created_at', { ascending: false })
        .limit(12);

      if (data) {
        const transformedPosts: Post[] = data.map((post) => ({
          id: post.id,
          title: post.title,
          date: formatDate(post.created_at),
          summary: post.excerpt || '',
          slug: post.slug,
          featured_image: post.featured_image,
          tags: post.tags ?? undefined,
          read_time: post.read_time,
          author_name: post.author_name,
        }));
        setPosts(transformedPosts);
      }
      setLoading(false);
    }

    fetchPosts();
  }, []);

  const checkScroll = () => {
    const container = scrollContainerRef.current;
    if (container) {
      setCanScrollLeft(container.scrollLeft > 0);
      setCanScrollRight(
        container.scrollLeft < container.scrollWidth - container.clientWidth,
      );
    }
  };

  const scroll = (direction: 'left' | 'right') => {
    const container = scrollContainerRef.current;
    if (container) {
      const cardWidth = isSmallScreen ? 180 : 280;
      const scrollAmount = cardWidth;
      container.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (container) {
      container.addEventListener('scroll', checkScroll);
      checkScroll();
      return () => container.removeEventListener('scroll', checkScroll);
    }
  }, [posts]);

  const containerStyle: React.CSSProperties = {
    flex: '0 0 auto',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    minHeight: 0,
    height: isSmallScreen ? 'min(52%, 300px)' : '48%',
  };

  const headerStyle: React.CSSProperties = {
    fontFamily: 'var(--font-body)',
    fontSize: 'clamp(20px, 3vw, 28px)',
    fontWeight: 700,
    color: '#FFFFFF',
    paddingLeft: 'clamp(16px, 3vw, 24px)',
    paddingRight: 'clamp(6px, 1vh, 12px)',
    paddingTop: 'clamp(6px, 1vh, 12px)',
    paddingBottom: 'clamp(6px, 1vh, 12px)',
    margin: '0',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  };

  const headerRowStyle: React.CSSProperties = {
    position: 'relative',
    borderTop: '1px solid rgba(255, 255, 255, 0.2)',
    borderBottom: '1px solid rgba(255, 255, 255, 0.2)',
    flexShrink: 0,
  };

  // Out of flow, so the button never makes the header taller.
  const actionStyle: React.CSSProperties = {
    position: 'absolute',
    right: 0,
    top: '50%',
    transform: 'translateY(-50%)',
  };

  const header = (
    <div style={headerRowStyle}>
      <h2 style={headerStyle}>Recent Blogs</h2>
      {action && <div style={actionStyle}>{action}</div>}
    </div>
  );

  const carouselWrapperStyle: React.CSSProperties = {
    position: 'relative',
    flex: 1,
    display: 'flex',
    overflow: 'hidden',
    minHeight: 0,
  };

  const carouselStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'row',
    gap: 'clamp(12px, 2vh, 24px)',
    paddingLeft: 'clamp(12px, 2vh, 24px)',
    paddingRight: 'clamp(12px, 2vh, 24px)',
    paddingTop: 'clamp(10px, 2.5vh, 32px)',
    paddingBottom: 'clamp(10px, 2.5vh, 32px)',
    overflowX: 'auto',
    overflowY: 'hidden',
    flex: 1,
    alignItems: 'center',
    scrollBehavior: 'smooth',
    scrollbarWidth: 'none',
    msOverflowStyle: 'none',
  } as React.CSSProperties;

  const arrowButtonStyle: React.CSSProperties = {
    position: 'absolute',
    top: '50%',
    transform: 'translateY(-50%)',
    backgroundColor: '#363D44',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '50%',
    width: 'clamp(32px, 5vw, 48px)',
    height: 'clamp(32px, 5vw, 48px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    zIndex: 10,
    transition: 'background-color 0.2s ease, border-color 0.2s ease',
    color: '#FFFFFF',
    fontSize: 'clamp(16px, 2vw, 24px)',
    fontWeight: 'bold',
    userSelect: 'none',
  };

  const emptyStyle: React.CSSProperties = {
    fontFamily: 'var(--font-body)',
    fontSize: 'clamp(10px, 1.3vw, 14px)',
    fontWeight: 400,
    color: '#666666',
    textAlign: 'center',
    padding: 'clamp(20px, 3vh, 40px)',
  };

  if (loading) {
    return (
      <div style={containerStyle}>
        {header}
        <div style={carouselWrapperStyle}>
          <div style={carouselStyle}>
            {[...Array(4)].map((_, i) => (
              <SkeletonCard key={i} isSmallScreen={isSmallScreen} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      {header}
      <div style={carouselWrapperStyle}>
        {canScrollLeft && (
          <button
            style={{
              ...arrowButtonStyle,
              left: 'clamp(8px, 1vh, 16px)',
            }}
            onClick={() => scroll('left')}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#E5532C';
              e.currentTarget.style.borderColor = '#E5532C';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#363D44';
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.2)';
            }}
          >
            <ChevronLeft size="1em" strokeWidth={2.5} />
          </button>
        )}
        <div ref={scrollContainerRef} style={carouselStyle}>
          {posts.length === 0 ? (
            <p style={emptyStyle}>No recent posts yet</p>
          ) : (
            posts.map((post) => (
              <BlogCard
                key={post.id}
                post={post}
                isSmallScreen={isSmallScreen}
              />
            ))
          )}
        </div>
        {canScrollRight && (
          <button
            style={{
              ...arrowButtonStyle,
              right: 'clamp(8px, 1vh, 16px)',
            }}
            onClick={() => scroll('right')}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#E5532C';
              e.currentTarget.style.borderColor = '#E5532C';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#363D44';
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.2)';
            }}
          >
            <ChevronRight size="1em" strokeWidth={2.5} />
          </button>
        )}
      </div>
    </div>
  );
}
