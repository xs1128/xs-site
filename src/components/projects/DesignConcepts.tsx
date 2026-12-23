import type { CSSProperties, ReactNode } from 'react';
import { DayScene } from './day/DayScene';
import styles from './design-concepts.module.css';

const words = ['Still', 'not', 'done.', 'Good.'];
const delay = (step: number) => ({ '--step': step }) as CSSProperties;

export interface DesignConceptsProps {
  children: ReactNode;
}

export function DesignConcepts({ children }: DesignConceptsProps) {
  return (
    <>
      <DayScene>{children}</DayScene>
      <section
        className={styles.type}
        data-surface
        data-tone="light"
        aria-label="Where it stands"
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
