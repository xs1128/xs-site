'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Canvas } from '@react-three/fiber';
import { Waves, Sparkles, Maximize2, X } from 'lucide-react';
import { useIsMobile } from '@/hooks/useBreakpoint';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import Tooltip from '@/components/blog/ui/Tooltip';
import InteractiveScene from './scene/InteractiveScene';
import { hasGpu } from './scene/gpu';
import { CAMERA_FOV, PAPER, cameraDistance } from './scene/stage';
import SceneSkeleton, { EXIT_ANIMATION_MS, SHOW_MS } from './SceneSkeleton';

const RICH_SCENE_KEY = 'blog:rich-scene';
const OVERLAY_Z = 10100;
const EXIT_MS = 200;
const READY_TIMEOUT_MS = 8000;
const CANVAS_AFTER_MS = 120;
/* The enlarged panel is nearly solid by now, so the show can start. */
const PANEL_SETTLE_MS = 220;
/* The cube opens its eyes before anything else happens. */
const WAKE_MS = 520;

const OVERLAY_CSS = `
.scene-overlay {
  position: fixed;
  inset: 0;
  z-index: ${OVERLAY_Z};
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(18, 22, 28, 0);
  transition: background-color 320ms var(--ease-out-quint);
}
.scene-overlay[data-open="true"] {
  background-color: rgba(18, 22, 28, 0.55);
}
.scene-overlay[data-closing="true"] {
  transition-duration: ${EXIT_MS}ms;
}

.scene-panel {
  position: relative;
  width: min(1080px, 92vw);
  height: min(680px, 80vh);
  border-radius: 4px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background-color: var(--color-background, var(--color-landing-bg));
  border: 1px solid rgba(0, 0, 0, 0.25);
  transform-origin: center;
  transform: scale(0.96);
  opacity: 0;
  transition:
    transform 320ms var(--ease-out-quint),
    opacity 320ms var(--ease-out-quint);
}
.scene-panel[data-open="true"] {
  transform: scale(1);
  opacity: 1;
}
.scene-panel[data-closing="true"] {
  transition-duration: ${EXIT_MS}ms;
}

.scene-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.scene-canvas-fade {
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
}
.scene-canvas-fade[data-seen="true"] {
  opacity: 1;
}
.scene-canvas-fade[data-ready="true"] {
  opacity: 1;
  pointer-events: auto;
}
.scene-curtain {
  position: absolute;
  inset: 0;
  background: ${PAPER.sky};
  animation: scene-curtain 240ms ease-out backwards;
}
@keyframes scene-curtain {
  from {
    opacity: 0;
  }
}
.scene-skeleton {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.scene-icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border-radius: 8px;
  cursor: pointer;
  backdrop-filter: blur(6px);
  transition:
    transform 160ms var(--ease-out-quint),
    background-color 200ms ease,
    color 200ms ease,
    border-color 200ms ease;
}
.scene-icon-btn:active {
  transform: scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .scene-panel {
    transform: none;
  }
  .scene-panel[data-open="true"] {
    transform: none;
  }
  .scene-icon-btn:active {
    transform: none;
  }
}
`;

function iconButtonStyle(isDark: boolean): React.CSSProperties {
  return {
    border: `1px solid ${isDark ? 'rgba(255,255,255,0.45)' : 'rgba(42,47,53,0.25)'}`,
    backgroundColor: isDark ? 'rgba(20,28,42,0.45)' : 'rgba(255,255,255,0.55)',
    color: isDark ? '#FFFFFF' : '#2A2F35',
  };
}

/* The paper theatre always plays to its end, then the scene comes in. When the
   box is resized or covered, the next showing starts from the top. */
function SceneCanvas({
  isMobile,
  rich,
  active,
  busy = false,
  covered = false,
}: {
  isMobile: boolean;
  rich: boolean;
  active: boolean;
  /** The box is changing size. */
  busy?: boolean;
  /** Out of sight behind the enlarged panel, or in a panel still opening. */
  covered?: boolean;
}) {
  const isStill = useReducedMotion();
  const [hasCanvas, setHasCanvas] = useState(false);
  const [isSceneReady, setIsSceneReady] = useState(false);
  // Held here because Canvas goes back to its `dpr` prop on every render.
  const [pixelRatio, setPixelRatio] = useState<number | null>(null);
  // Each showing has a number. These hold the last one to reach each step.
  const [showing, setShowing] = useState(0);
  const [played, setPlayed] = useState(-1);
  const [awake, setAwake] = useState(-1);
  const [cleared, setCleared] = useState(-1);

  const isBlocked = busy || (covered && !isStill);
  const [wasBlocked, setWasBlocked] = useState(isBlocked);
  if (isBlocked !== wasBlocked) {
    setWasBlocked(isBlocked);
    if (isBlocked && played === showing) setShowing(showing + 1);
  }

  const isPlayed = played === showing;
  const isWaking = isPlayed && isSceneReady && !isBlocked;
  const isShowing = isWaking && awake === showing;
  const isCleared = isShowing && cleared === showing;
  const exit = rich ? 'melt' : 'strike';

  // Starting WebGL blocks the page, so the theatre gets on screen first.
  useEffect(() => {
    if (covered || hasCanvas) return;
    const timer = setTimeout(() => setHasCanvas(true), CANVAS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [covered, hasCanvas]);

  useEffect(() => {
    if (!active || isSceneReady) return;
    const timer = setTimeout(() => setIsSceneReady(true), READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [active, isSceneReady]);

  useEffect(() => {
    if (!active || covered || isPlayed) return;
    const timer = setTimeout(() => setPlayed(showing), isStill ? 0 : SHOW_MS);
    return () => clearTimeout(timer);
  }, [active, covered, isPlayed, showing, isStill]);

  useEffect(() => {
    if (!isWaking) return;
    const timer = setTimeout(() => setAwake(showing), isStill ? 0 : WAKE_MS);
    return () => clearTimeout(timer);
  }, [isWaking, showing, isStill]);

  // The skeleton leaves the page once it is covered, so it stops animating.
  useEffect(() => {
    if (!isShowing) return;
    const timer = setTimeout(
      () => setCleared(showing),
      EXIT_ANIMATION_MS[exit] + 50,
    );
    return () => clearTimeout(timer);
  }, [isShowing, showing, exit]);

  // Nothing is drawn behind the paper, except to load and to line up the swap.
  const isDrawing = active && !isBlocked && (isPlayed || !isSceneReady);

  return (
    <div className="scene-stage">
      <div
        className="scene-canvas-fade"
        data-ready={isShowing}
        data-seen={showing > 0}
      >
        {hasCanvas && (
          <Canvas
            camera={{
              position: [0, 0, cameraDistance(isMobile, rich)],
              fov: CAMERA_FOV,
            }}
            style={{ width: '100%', height: '100%', display: 'block' }}
            resize={{ offsetSize: true }}
            dpr={pixelRatio ?? [1, isMobile || rich ? 1.5 : 2]}
            frameloop={isDrawing ? 'demand' : 'never'}
            // The rich scene smooths its own edges, after the lens effects.
            gl={{ toneMappingExposure: rich ? 0.62 : 1, antialias: !rich }}
          >
            <InteractiveScene
              isMobile={isMobile}
              rich={rich}
              isLive={isShowing}
              onReady={() => setIsSceneReady(true)}
              onPixelRatio={setPixelRatio}
            />
          </Canvas>
        )}
      </div>
      {!isShowing && <div className="scene-curtain" />}
      {!covered && !isCleared && (
        <div className="scene-skeleton">
          <SceneSkeleton
            key={showing}
            isMobile={isMobile}
            isReplay={showing > 0}
            stage={isWaking ? 'awake' : 'asleep'}
            exit={isShowing ? exit : undefined}
          />
        </div>
      )}
    </div>
  );
}

export default function ThreeDCanvas({
  isResizing = false,
}: {
  isResizing?: boolean;
}) {
  const isMobile = useIsMobile();
  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isOnscreen, setIsOnscreen] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(true);
  const [isMounted, setIsMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isSettled, setIsSettled] = useState(false);
  // Software rendering needs seconds to start the sea, so without a GPU the
  // visitor gets the plain scene until they ask for more.
  const [isRich, setIsRich] = useState(
    () =>
      typeof window === 'undefined' ||
      (window.localStorage.getItem(RICH_SCENE_KEY) ??
        (hasGpu() ? 'on' : 'off')) !== 'off',
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(([entry]) =>
      setIsOnscreen(entry.isIntersecting),
    );
    observer.observe(container);

    const onVisibilityChange = () => setIsPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    closeTimer.current = setTimeout(() => {
      setIsMounted(false);
      setIsSettled(false);
    }, EXIT_MS);
  }, []);

  const open = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setIsMounted(true);
  };

  useEffect(() => {
    if (!isMounted) return;

    const frame = requestAnimationFrame(() => setIsOpen(true));
    const settle = setTimeout(() => setIsSettled(true), PANEL_SETTLE_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, [isMounted]);

  useEffect(() => {
    if (!isMounted) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isMounted, close]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  const toggleRich = () => {
    setIsRich((previous) => {
      const next = !previous;
      window.localStorage.setItem(RICH_SCENE_KEY, next ? 'on' : 'off');
      return next;
    });
  };

  const containerStyle: React.CSSProperties = {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    minHeight: 0,
    border: '1px solid rgba(0, 0, 0, 0.22)',
    margin: 0,
    backgroundColor: 'var(--color-background)',
    position: 'relative',
  };

  const controlsStyle: React.CSSProperties = {
    position: 'absolute',
    top: '10px',
    right: '10px',
    zIndex: 5,
    display: 'flex',
    gap: '8px',
  };

  const richButton = (
    <Tooltip
      label={isRich ? 'Animated background: on' : 'Animated background: off'}
      placement="bottom"
    >
      <button
        type="button"
        className="scene-icon-btn"
        onClick={toggleRich}
        style={iconButtonStyle(isRich)}
        aria-pressed={isRich}
        aria-label={
          isRich
            ? 'Turn off the animated background'
            : 'Turn on the animated background'
        }
      >
        {isRich ? <Waves size={18} /> : <Sparkles size={18} />}
      </button>
    </Tooltip>
  );

  return (
    <>
      <style>{OVERLAY_CSS}</style>

      <div ref={containerRef} style={containerStyle}>
        <div style={controlsStyle}>
          {richButton}
          {!isMobile && (
            <Tooltip label="Enlarge" placement="bottom">
              <button
                type="button"
                className="scene-icon-btn"
                onClick={open}
                style={iconButtonStyle(isRich)}
                aria-label="Enlarge the 3D scene"
              >
                <Maximize2 size={18} />
              </button>
            </Tooltip>
          )}
        </div>

        <SceneCanvas
          key={isRich ? 'rich' : 'plain'}
          isMobile={isMobile}
          rich={isRich}
          active={isOnscreen && isPageVisible && !isMounted}
          busy={isResizing}
          covered={isMounted}
        />
      </div>

      {isMounted &&
        createPortal(
          <div
            className="scene-overlay"
            data-open={isOpen}
            data-closing={!isOpen}
            onClick={close}
            role="dialog"
            aria-modal="true"
            aria-label="3D scene"
          >
            <div
              className="scene-panel"
              data-open={isOpen}
              data-closing={!isOpen}
              onClick={(event) => event.stopPropagation()}
            >
              <div style={{ ...controlsStyle, top: '12px', right: '12px' }}>
                {richButton}
                <Tooltip label="Close" placement="bottom">
                  <button
                    type="button"
                    className="scene-icon-btn"
                    autoFocus
                    onClick={close}
                    style={iconButtonStyle(isRich)}
                    aria-label="Close the enlarged 3D scene"
                  >
                    <X size={18} />
                  </button>
                </Tooltip>
              </div>
              <SceneCanvas
                key={isRich ? 'rich' : 'plain'}
                isMobile={isMobile}
                rich={isRich}
                active={isPageVisible}
                covered={!isSettled}
              />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
