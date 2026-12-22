'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import type { Moment } from '@/types/post';
import MomentDeck from './MomentDeck';
import MomentImage from './MomentImage';
import { useMoments } from './useMoments';
import styles from './moments.module.css';

/** Grid widths for the page: the pile's column, shut and open. */
export const MOMENTS_SHUT = '64px';
export const MOMENTS_OPEN = 'clamp(320px, 30vw, 560px)';

function Pile({ moments }: { moments: Moment[] | null }) {
  return (
    <span className={styles.pile}>
      {[2, 1, 0].map((index) => {
        const moment = moments?.[index];
        return (
          <span key={index} className={styles.print} data-place={index}>
            {moment && (
              <MomentImage
                src={moment.image}
                alt=""
                sizes="48px"
                className={styles.image}
              />
            )}
          </span>
        );
      })}
    </span>
  );
}

function Header({
  ref,
  onClose,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  onClose: () => void;
}) {
  return (
    <div className={styles.header}>
      <h2 className={styles.heading}>Random moment</h2>
      <button
        ref={ref}
        type="button"
        className={styles.close}
        aria-label="Close random moment"
        onClick={onClose}
      >
        <X size={22} />
      </button>
    </div>
  );
}

function Deck({
  moments,
  isActive,
}: {
  moments: Moment[] | null;
  isActive: boolean;
}) {
  return moments ? (
    <MomentDeck moments={moments} isActive={isActive} />
  ) : (
    <p className={styles.empty} role="status">
      Finding photos…
    </p>
  );
}

/** Desktop: a slim tab beside the page that opens into a panel. */
export function MomentsPanel({
  isOpen,
  onToggle,
}: {
  isOpen: boolean;
  onToggle: () => void;
}) {
  const moments = useMoments();
  const tabRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(isOpen);
  const [hasOpened, setHasOpened] = useState(isOpen);
  if (isOpen && !hasOpened) setHasOpened(true);

  // Each side goes inert when it hides, so focus has to follow.
  useEffect(() => {
    if (wasOpen.current === isOpen) return;
    wasOpen.current = isOpen;
    (isOpen ? closeRef : tabRef).current?.focus({ preventScroll: true });
  }, [isOpen]);

  return (
    <div className={styles.column} data-open={isOpen}>
      <button
        ref={tabRef}
        type="button"
        className={styles.tab}
        aria-expanded={isOpen}
        aria-label="Open random moment"
        inert={isOpen}
        onClick={onToggle}
      >
        <Pile moments={moments} />
        <span className={styles.tabLabel}>Random moment</span>
      </button>
      <section
        className={styles.panel}
        style={{ width: MOMENTS_OPEN }}
        aria-label="Random moment"
        inert={!isOpen}
        onKeyDown={(event) => {
          const isInViewer = (event.target as Element).closest('dialog');
          if (event.key === 'Escape' && !isInViewer) onToggle();
        }}
      >
        <Header ref={closeRef} onClose={onToggle} />
        {hasOpened && <Deck moments={moments} isActive={isOpen} />}
      </section>
    </div>
  );
}

/** Fetches only once the sheet is open, so phones pay for no unseen photos. */
function SheetDeck() {
  return <Deck moments={useMoments()} isActive />;
}

/** Phone: a button in a section header that opens a sheet. */
export function MomentsButton() {
  const sheetRef = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const open = () => {
    setIsOpen(true);
    sheetRef.current?.showModal();
    // Or the browser picks the close button and draws a ring on it.
    sheetRef.current?.focus();
  };
  const close = () => sheetRef.current?.close();

  return (
    <>
      <button
        type="button"
        className={styles.chip}
        aria-haspopup="dialog"
        onClick={open}
      >
        <Camera size={20} />
        Moments
      </button>
      <dialog
        ref={sheetRef}
        tabIndex={-1}
        className={styles.sheet}
        aria-label="Random moment"
        onClose={(event) => {
          // React also bubbles the close of the photo viewer inside.
          if (event.target === event.currentTarget) setIsOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className={styles.sheetBody}>
          <Header onClose={close} />
          {isOpen && <SheetDeck />}
        </div>
      </dialog>
    </>
  );
}
