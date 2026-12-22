import { LOGOS, type LogoName } from '@/lib/logos';

export interface LogoProps {
  name: LogoName;
  size: number;
}

export function Logo({ name, size }: LogoProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={LOGOS[name]} />
    </svg>
  );
}
