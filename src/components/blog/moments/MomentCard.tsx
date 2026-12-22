'use client';

import { memo, useRef } from 'react';
import type { Moment } from '@/types/post';
import MomentPhoto, { ratioOf, type Shape } from './MomentPhoto';
import styles from './moments.module.css';

/** Where a thrown photo flies, in px from the pile. */
export interface Throw {
  x: number;
  y: number;
}

const DRAG_START_PX = 6;
const THROW_PX = 80;
const FLICK_PX_PER_MS = 0.45;
const FLIGHT_PX = 620;

const tiltOf = (id: number) => (((id * 37) % 9) - 4) * 0.8;

interface MomentCardProps {
  moment: Moment;
  /** 0 is the top photo, -1 the one that was just thrown. */
  depth: number;
  shape: Shape | undefined;
  canThrow: boolean;
  onShape: (id: number, shape: Shape) => void;
  onThrow: (exit: Throw) => void;
  onLook: (moment: Moment) => void;
}

export default memo(function MomentCard({
  moment,
  depth,
  shape,
  canThrow,
  onShape,
  onThrow,
  onLook,
}: MomentCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    time: number;
    isMoving: boolean;
  } | null>(null);
  const wasDragged = useRef(false);
  const isTop = depth === 0;

  // Written to the element, so a drag never renders React.
  const place = (x: number, y: number) => {
    const card = cardRef.current;
    if (!card) return;
    card.style.setProperty('--drag-x', `${x}px`);
    card.style.setProperty('--drag-y', `${y}px`);
    card.style.setProperty('--drag-turn', `${x * 0.05}deg`);
  };

  const release = () => {
    drag.current = null;
    cardRef.current?.removeAttribute('data-dragging');
    place(0, 0);
  };

  const onPointerDown = (event: React.PointerEvent) => {
    wasDragged.current = false;
    if (!isTop || !canThrow || !event.isPrimary || event.button !== 0) return;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
      isMoving: false,
    };
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const start = drag.current;
    const card = cardRef.current;
    if (!start || !card) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (!start.isMoving) {
      if (Math.hypot(x, y) < DRAG_START_PX) return;
      start.isMoving = true;
      wasDragged.current = true;
      card.setPointerCapture(event.pointerId);
      card.setAttribute('data-dragging', '');
    }
    place(x, y);
  };

  const onPointerUp = (event: React.PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    const distance = Math.hypot(x, y);
    const speed = distance / Math.max(1, event.timeStamp - start.time);
    release();
    if (!start.isMoving) return;
    if (distance > THROW_PX || (distance > 24 && speed > FLICK_PX_PER_MS)) {
      const reach = FLIGHT_PX / distance;
      onThrow({ x: x * reach, y: y * reach });
    }
  };

  return (
    <div
      ref={cardRef}
      className={styles.card}
      data-moment={moment.id}
      data-depth={depth}
      inert={!isTop}
      style={
        {
          '--tilt': `${tiltOf(moment.id)}deg`,
          '--ratio': ratioOf(shape),
        } as React.CSSProperties
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={release}
      onLostPointerCapture={() => drag.current && release()}
    >
      <MomentPhoto
        moment={moment}
        shape={shape}
        onShape={onShape}
        onLook={() => {
          if (!wasDragged.current) onLook(moment);
        }}
      />
    </div>
  );
});
