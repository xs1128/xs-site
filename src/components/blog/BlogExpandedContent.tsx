'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useIsMobile } from '@/hooks/useBreakpoint';
import SeriesGrid from './SeriesGrid';
import SceneSkeleton from './SceneSkeleton';

function ScenePlaceholder({
  ref,
  children,
}: {
  ref?: React.Ref<HTMLDivElement>;
  children?: React.ReactNode;
}) {
  return (
    <div
      ref={ref}
      style={{
        flex: 1,
        position: 'relative',
        minHeight: 0,
        overflow: 'hidden',
        // Same frame as ThreeDCanvas, so nothing shifts when it arrives.
        border: '1px solid rgba(0, 0, 0, 0.22)',
        backgroundColor: 'var(--color-landing-bg)',
      }}
    >
      {children}
    </div>
  );
}

function LoadingScene() {
  return (
    <ScenePlaceholder>
      <SceneSkeleton isMobile={useIsMobile()} />
    </ScenePlaceholder>
  );
}

const ThreeDCanvas = dynamic(() => import('./ThreeDCanvas'), {
  ssr: false,
  loading: () => <LoadingScene />,
});

// Three.js is about 260 KB, so it downloads only once its box is on screen.
function SceneOnceVisible({ isResizing }: { isResizing: boolean }) {
  const placeholder = useRef<HTMLDivElement>(null);
  const [isWanted, setIsWanted] = useState(false);

  useEffect(() => {
    if (isWanted || !placeholder.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setIsWanted(true);
    });
    observer.observe(placeholder.current);
    return () => observer.disconnect();
  }, [isWanted]);

  return isWanted ? (
    <ThreeDCanvas isResizing={isResizing} />
  ) : (
    <ScenePlaceholder ref={placeholder} />
  );
}

interface BlogExpandedContentProps {
  isSmallScreen?: boolean;
  isResizing?: boolean;
}

export default function BlogExpandedContent({
  isSmallScreen = false,
  isResizing = false,
}: BlogExpandedContentProps) {
  const containerStyle: React.CSSProperties = {
    flex: 1,
    display: 'flex',
    flexDirection: isSmallScreen ? 'column' : 'row',
    overflow: 'hidden',
    minHeight: 0,
    gap: 0,
  };

  const sectionStyle: React.CSSProperties = {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    minHeight: 0,
    borderRight: isSmallScreen ? 'none' : '1px solid rgba(255, 255, 255, 0.1)',
    margin: 0, // Explicitly set margin to 0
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
    borderTop: '1px solid rgba(255, 255, 255, 0.2)',
    borderBottom: '1px solid rgba(255, 255, 255, 0.2)',
    flexShrink: 0,
  };

  const contentStyle: React.CSSProperties = {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    minHeight: 0,
    padding: 0,
    margin: 0, // Explicitly set margin to 0
  };

  return (
    <div style={containerStyle}>
      {/* Mobile: 3D Animation Section first, Desktop: Series first */}
      {isSmallScreen && <SceneOnceVisible isResizing={isResizing} />}

      {/* Featured Series Section */}
      <div style={sectionStyle}>
        <h2 style={headerStyle}>Series</h2>
        <div style={contentStyle}>
          <SeriesGrid isSmallScreen={isSmallScreen} />
        </div>
      </div>

      {/* Desktop: 3D Animation Section second */}
      {!isSmallScreen && <SceneOnceVisible isResizing={isResizing} />}
    </div>
  );
}
