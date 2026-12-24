import { Component, Suspense } from "react";
import type { ReactElement, ReactNode } from "react";

class RouteBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  public state = { failed: false };

  public static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  public render(): ReactNode {
    if (this.state.failed) {
      return <section className="card"><p className="error" role="alert">Could not load this page. Please reload the page.</p>
        <button type="button" onClick={(): void => window.location.reload()}>Reload page</button></section>;
    }
    return this.props.children;
  }
}

export function RouteContent({ children }: { children: ReactNode }): ReactElement {
  return (
    <RouteBoundary>
      <Suspense fallback={<p role="status">Loading page...</p>}>{children}</Suspense>
    </RouteBoundary>
  );
}
