import type { ReactElement, ReactNode } from "react";
import type { AuthUser } from "../../types/auth";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { WorkspaceProvider } from "../../context/WorkspaceContext";

interface AppShellProps {
  user: AuthUser;
  onLogout: () => Promise<void>;
  children: ReactNode;
}

export function AppShell({ user, onLogout, children }: AppShellProps): ReactElement {
  return (
    <WorkspaceProvider>
      <div className="app-shell">
        <Sidebar user={user} onLogout={onLogout} />
        <div className="app-shell__body">
          <TopBar />
          <main className="app-shell__content">{children}</main>
        </div>
      </div>
    </WorkspaceProvider>
  );
}
