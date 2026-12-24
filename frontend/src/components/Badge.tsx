import type { HTMLAttributes, ReactElement } from "react";

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: "neutral" | "sage" | "amber" | "coral";
}

export function Badge({
  tone = "neutral",
  className = "",
  children,
  ...props
}: BadgeProps): ReactElement {
  return <span className={`badge badge--${tone} ${className}`} {...props}>{children}</span>;
}
