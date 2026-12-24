import type { ReactElement, ReactNode } from "react";

interface WatercolorBackgroundProps {
  children: ReactNode;
  className?: string;
}

export function WatercolorBackground({
  children,
  className = ""
}: WatercolorBackgroundProps): ReactElement {
  return <div className={`watercolor-background ${className}`}>{children}</div>;
}
