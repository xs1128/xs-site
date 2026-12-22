'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { Moment } from '@/types/post';
import MomentImage, { PRINT_SIZES } from './MomentImage';
import styles from './moments.module.css';

interface MomentViewerProps {
  moment: Moment;
  onClose: () => void;
}

/** The whole photo, as big as the screen allows. A click anywhere closes it. */
export default function MomentViewer({ moment, onClose }: MomentViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    dialog?.focus(); // Not the close button, which would get a ring.
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      className={styles.viewer}
      aria-label={moment.title}
      // Strict Mode shuts and reopens it, and that close event arrives late.
      onClose={() => {
        if (!dialogRef.current?.open) onClose();
      }}
      onClick={() => dialogRef.current?.close()}
    >
      <button type="button" className={styles.iconButton} aria-label="Close">
        <X size={22} />
      </button>
      <div className={styles.viewerPhoto}>
        {/* The print shows at once; the sharp one covers it when it arrives. */}
        <MomentImage
          key={`print-${moment.id}`}
          src={moment.image}
          alt=""
          sizes={PRINT_SIZES}
          className={styles.viewerImage}
        />
        <MomentImage
          key={moment.id}
          src={moment.image}
          alt={moment.title}
          sizes="92vw"
          className={styles.viewerImage}
        />
      </div>
      <div className={styles.viewerCaption}>
        <p className={styles.title}>{moment.title}</p>
        <p className={styles.meta}>
          {[moment.location, moment.date].filter(Boolean).join(' · ')}
        </p>
      </div>
    </dialog>
  );
}
