import type { ReactElement } from "react";

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: "small" | "medium" | "large";
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part): string => part.charAt(0).toUpperCase())
    .join("");
}

export function Avatar({ name, src, size = "medium" }: AvatarProps): ReactElement {
  return (
    <span className={`avatar avatar--${size}`} aria-label={name}>
      {src ? <img src={src} alt="" /> : <span aria-hidden="true">{initials(name)}</span>}
    </span>
  );
}
