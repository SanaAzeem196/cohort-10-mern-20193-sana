import type { ReactElement } from "react";

interface LeafSprigProps {
  className?: string;
  mirrored?: boolean;
  rotated?: number;
}

export function LeafSprig({
  className = "",
  mirrored = false,
  rotated = 0
}: LeafSprigProps): ReactElement {
  return (
    <svg
      className={`leaf-sprig ${className}`}
      style={{ transform: `rotate(${rotated}deg) scaleX(${mirrored ? -1 : 1})` }}
      viewBox="0 0 120 100"
      aria-hidden="true"
    >
      <path d="M9 92C33 74 54 52 65 12" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M28 73C17 63 15 51 18 42c12 3 20 13 22 24C36 70 32 72 28 73Z" fill="currentColor" opacity=".7" />
      <path d="M40 59C33 48 34 36 39 28c10 6 15 15 13 27Z" fill="currentColor" opacity=".55" />
      <path d="M53 43C48 31 50 20 57 13c8 8 11 17 7 27Z" fill="currentColor" opacity=".65" />
      <path d="M28 73c11 5 22 6 30 1-4-9-15-13-30-1Z" fill="currentColor" opacity=".55" />
      <path d="M43 58c13 3 24 1 31-6-7-7-18-8-31 6Z" fill="currentColor" opacity=".48" />
      <path d="M58 42c11 1 20-2 26-9-6-6-16-6-26 9Z" fill="currentColor" opacity=".58" />
    </svg>
  );
}
