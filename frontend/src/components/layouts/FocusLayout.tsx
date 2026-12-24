import type { ReactElement, ReactNode } from "react";
import { WatercolorBackground } from "../WatercolorBackground";
import { LeafSprig } from "../LeafSprig";

interface FocusLayoutProps {
  children: ReactNode;
}

export function FocusLayout({ children }: FocusLayoutProps): ReactElement {
  return (
    <WatercolorBackground className="focus-layout">
      <LeafSprig className="focus-layout__leaf focus-layout__leaf--left" />
      <LeafSprig className="focus-layout__leaf focus-layout__leaf--right" mirrored />
      <main className="focus-layout__content">{children}</main>
    </WatercolorBackground>
  );
}
