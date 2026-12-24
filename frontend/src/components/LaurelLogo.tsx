import type { ReactElement } from "react";

interface LaurelLogoProps {
  compact?: boolean;
  className?: string;
}

export function LaurelLogo({ compact = false, className = "" }: LaurelLogoProps): ReactElement {
  return (
    <span className={`laurel-logo ${compact ? "laurel-logo--compact" : ""} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 52 52">
        <path d="M26 43C15 37 10 27 12 15" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M26 43c11-6 16-16 14-28" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M14 18c-6-1-8-5-8-9 5 0 9 3 8 9Zm2 8c-6-1-9-4-10-9 6-1 10 3 10 9Zm5 8c-6 0-10-3-12-7 6-2 11 1 12 7ZM38 18c6-1 8-5 8-9-5 0-9 3-8 9Zm-2 8c6-1 9-4 10-9-6-1-10 3-10 9Zm-5 8c6 0 10-3 12-7-6-2-11 1-12 7Z" fill="currentColor" />
      </svg>
    </span>
  );
}
