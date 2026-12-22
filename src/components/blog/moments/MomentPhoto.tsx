import type { Moment } from '@/types/post';
import MomentImage, { PRINT_SIZES, previewOf } from './MomentImage';
import styles from './moments.module.css';

/** A photo's shape once it has loaded, or 'lost' if it never will. */
export type Shape = number | 'lost';
export type Shapes = Record<number, Shape>;

export const ratioOf = (shape: Shape | undefined) =>
  typeof shape === 'number' ? Math.min(1.7, Math.max(0.62, shape)) : 0.8;

interface MomentPhotoProps {
  moment: Moment;
  shape: Shape | undefined;
  onShape: (id: number, shape: Shape) => void;
  onLook: () => void;
  onLoad?: () => void;
  isLazy?: boolean;
  tabIndex?: number;
}

/** The printed photo and its caption; the paper around it is the parent's. */
export default function MomentPhoto({
  moment,
  shape,
  onShape,
  onLook,
  onLoad,
  isLazy,
  tabIndex,
}: MomentPhotoProps) {
  return (
    <>
      <button
        type="button"
        className={styles.photo}
        data-loaded={shape !== undefined}
        aria-label={`Look closer: ${moment.title}`}
        tabIndex={tabIndex}
        style={{
          backgroundImage:
            typeof shape === 'number'
              ? `url("${previewOf(moment.image)}")`
              : undefined,
        }}
        onClick={() => {
          if (shape !== 'lost') onLook();
        }}
      >
        {shape === 'lost' ? (
          <span className={styles.lost}>This photo got lost at sea.</span>
        ) : (
          <MomentImage
            src={moment.image}
            alt=""
            sizes={PRINT_SIZES}
            className={styles.image}
            isLazy={isLazy}
            onLoad={(image) => {
              onShape(moment.id, image.naturalWidth / image.naturalHeight || 1);
              onLoad?.();
            }}
            onError={() => onShape(moment.id, 'lost')}
          />
        )}
      </button>
      <div className={styles.caption}>
        <p className={styles.title}>{moment.title}</p>
        <p className={styles.meta}>
          {[moment.location, moment.date].filter(Boolean).join(' · ')}
        </p>
      </div>
    </>
  );
}
