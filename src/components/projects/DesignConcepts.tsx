import type { CSSProperties, ReactNode } from 'react';
import { DayScene } from './DayScene';
import styles from './design-concepts.module.css';

const words = ['Big', 'words.', 'Few', 'of', 'them.'];
const delay = (step: number) => ({ '--step': step }) as CSSProperties;

export interface DesignConceptsProps {
  // The page's title and links, laid over the sunrise.
  children: ReactNode;
}

// How this site is designed, shown and not told: its colour and calm as one day
// in the sand, then its type inside the sun.
export function DesignConcepts({ children }: DesignConceptsProps) {
  return (
    <>
      <DayScene>{children}</DayScene>
      <section
        className={styles.type}
        data-surface
        data-tone="light"
        aria-label="Typography"
      >
        <h2 aria-label={words.join(' ')}>
          {words.map((word, i) => (
            <span key={word} className={styles.word} aria-hidden="true">
              <span style={delay(i)}>{word}</span>
            </span>
          ))}
        </h2>
      </section>
    </>
  );
}
