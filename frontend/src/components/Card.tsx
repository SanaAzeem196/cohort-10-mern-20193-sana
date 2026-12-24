import type { HTMLAttributes, ReactElement } from "react";
import { LeafSprig } from "./LeafSprig";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  withLeafCorners?: boolean;
}

export function Card({
  withLeafCorners = true,
  className = "",
  children,
  ...props
}: CardProps): ReactElement {
  return (
    <div className={`card-panel ${className}`} {...props}>
      {withLeafCorners && (
        <>
          <LeafSprig className="card-panel__leaf card-panel__leaf--top" />
          <LeafSprig className="card-panel__leaf card-panel__leaf--top-right" mirrored />
          <LeafSprig className="card-panel__leaf card-panel__leaf--bottom" rotated={180} mirrored />
          <LeafSprig className="card-panel__leaf card-panel__leaf--bottom-right" rotated={180} />
        </>
      )}
      {children}
    </div>
  );
}
