import Image, { getImageProps } from 'next/image';
import { isOptimizable } from '@/lib/blog/images';

/** A few KB: enough to know a photo's shape and stand in while it loads. */
export function previewOf(src: string): string {
  return isOptimizable(src)
    ? getImageProps({ src, alt: '', width: 64, height: 64 }).props.src
    : src;
}

/** The size used on paper. The big view reuses it, so it is already loaded. */
export const PRINT_SIZES = '(max-width: 767px) 80vw, 30vw';

interface MomentImageProps {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  isLazy?: boolean;
  onLoad?: (image: HTMLImageElement) => void;
  onError?: () => void;
}

export default function MomentImage({
  src,
  alt,
  sizes,
  className,
  isLazy = false,
  onLoad,
  onError,
}: MomentImageProps) {
  const shared = {
    src,
    alt,
    className,
    draggable: false,
    loading: isLazy ? ('lazy' as const) : ('eager' as const),
    onError,
    onLoad: (event: React.SyntheticEvent<HTMLImageElement>) =>
      onLoad?.(event.currentTarget),
  };
  return isOptimizable(src) ? (
    <Image {...shared} alt={alt} fill sizes={sizes} />
  ) : (
    <img {...shared} alt={alt} decoding="async" />
  );
}
