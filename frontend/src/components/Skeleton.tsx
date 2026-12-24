import type { ReactElement } from "react";

interface SkeletonProps {
  variant?: "card" | "line" | "circle";
  className?: string;
}

export function Skeleton({ variant = "line", className = "" }: SkeletonProps): ReactElement {
  return <span aria-hidden="true" className={`skeleton skeleton--${variant} ${className}`} />;
}
