import type { CSSProperties } from 'react';
import styles from './design-concepts.module.css';

const words = ['Big', 'words.', 'Few', 'of', 'them.'];
const delay = (step: number) => ({ '--step': step }) as CSSProperties;

// How this site is designed, shown and not told: its colours, its type and its
// calm. Each scene plays as it scrolls into view, and rests finished.
export function DesignConcepts() {
  return (
    <section className={styles.concepts} aria-label="Design concepts">
      <div className={`${styles.scene} ${styles.colour}`}>
        <h2>
          Warm,
          <br />
          never loud.
        </h2>
        {/* The palette is the picture: a sun coming up over charcoal. */}
        <div className={styles.sun} aria-hidden="true">
          <span style={delay(0)} />
          <span style={delay(1)} />
          <span style={delay(2)} />
        </div>
        <div className={styles.ground} aria-hidden="true" />
      </div>

      <div className={`${styles.scene} ${styles.type}`}>
        <h2 aria-label={words.join(' ')}>
          {words.map((word, i) => (
            <span key={word} className={styles.word} aria-hidden="true">
              <span style={delay(i)}>{word}</span>
            </span>
          ))}
        </h2>
      </div>

      <div className={`${styles.scene} ${styles.calm}`}>
        <div className={styles.garden} aria-hidden="true">
          <span className={styles.rings} />
          <span className={styles.groove} />
          <span className={styles.ball} />
        </div>
        <h2>
          Calm,
          <br />
          with room to play.
        </h2>
      </div>
    </section>
  );
}
