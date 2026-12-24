import { useState } from "react";
import type { ReactElement } from "react";
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes, useParams } from "react-router-dom";
import { RouteGuard } from "./components/RouteGuard";
import { AuthLayout } from "./components/layouts/AuthLayout";
import { AppShell } from "./components/layouts/AppShell";
import { FocusLayout } from "./components/layouts/FocusLayout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { NotesPage } from "./pages/NotesPage";
import { NoteEditorPage } from "./pages/NoteEditorPage";
import { ProfilePage } from "./pages/ProfilePage";
import { PolicyPage } from "./pages/PolicyPage";
import { TrashPage } from "./pages/TrashPage";

function AppRoutes(): ReactElement {
  const { state, retry, logout } = useAuth();

  if (state.status === "loading") {
    return <main><p role="status">Checking your session...</p></main>;
  }
  if (state.status === "error") {
    return (
      <main>
        <section className="card">
          <p className="error" role="alert">{state.message}</p>
          <button type="button" onClick={retry}>Try again</button>
        </section>
      </main>
    );
  }

  return (
    <Routes>
      <Route path="/terms" element={<AuthLayout><PolicyPage kind="terms" /></AuthLayout>} />
      <Route path="/privacy" element={<AuthLayout><PolicyPage kind="privacy" /></AuthLayout>} />
      <Route element={<RouteGuard guestOnly />}>
        <Route path="/login" element={<AuthLayout><AuthPage key="login" mode="login" /></AuthLayout>} />
        <Route path="/signup" element={<AuthLayout><AuthPage key="register" mode="register" /></AuthLayout>} />
      </Route>
      <Route element={<RouteGuard />}>
        <Route path="/" element={<Navigate to="/notes" replace />} />
        <Route path="/notes" element={state.user
          ? <AppShell user={state.user} onLogout={async (): Promise<void> => { await logout(); }}><NotesPage /></AppShell>
          : <Navigate to="/login" replace />} />
        <Route path="/dashboard" element={state.user
          ? <AppShell user={state.user} onLogout={async (): Promise<void> => { await logout(); }}><DashboardPage /></AppShell>
          : <Navigate to="/login" replace />} />
        <Route path="/notes/new" element={<FocusLayout><NoteEditorPage /></FocusLayout>} />
        <Route path="/notes/edit/:id" element={<FocusLayout><NoteEditorPage /></FocusLayout>} />
        <Route path="/notes/trash" element={state.user
          ? <AppShell user={state.user} onLogout={async (): Promise<void> => { await logout(); }}><TrashPage /></AppShell>
          : <Navigate to="/login" replace />} />
        <Route path="/notes/:id" element={<LegacyNoteRedirect />} />
        <Route path="/profile" element={state.user
          ? <AppShell user={state.user} onLogout={async (): Promise<void> => { await logout(); }}><ProfilePage /></AppShell>
          : <Navigate to="/login" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/notes" replace />} />
    </Routes>
  );
}

function LegacyNoteRedirect(): ReactElement {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/notes/edit/${encodeURIComponent(id ?? "")}`} replace />;
}

export function createAppRouter(): ReturnType<typeof createBrowserRouter> {
  return createBrowserRouter([
    { path: "*", element: <AuthProvider><AppRoutes /></AuthProvider> }
  ]);
}

export default function App({ router: suppliedRouter }: { router?: ReturnType<typeof createBrowserRouter> }): ReactElement {
  const [router] = useState(() => suppliedRouter ?? createAppRouter());
  return (
    <RouterProvider router={router} />
  );
}
