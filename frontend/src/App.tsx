import { lazy, useState } from "react";
import type { ReactElement } from "react";
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes, useLocation, useParams } from "react-router-dom";
import { RouteGuard } from "./components/RouteGuard";
import { RouteContent } from "./components/RouteContent";
import { AuthLayout } from "./components/layouts/AuthLayout";
import { AppShell } from "./components/layouts/AppShell";
import { FocusLayout } from "./components/layouts/FocusLayout";
import { AuthProvider, useAuth } from "./context/AuthContext";
const AuthPage = lazy(() => import("./pages/AuthPage").then((module) => ({ default: module.AuthPage })));
const DashboardPage = lazy(() => import("./pages/DashboardPage").then((module) => ({ default: module.DashboardPage })));
const NotesPage = lazy(() => import("./pages/NotesPage").then((module) => ({ default: module.NotesPage })));
const NoteEditorPage = lazy(() => import("./pages/NoteEditorPage")
  .then((module) => ({ default: module.NoteEditorPage })));
const ProfilePage = lazy(() => import("./pages/ProfilePage").then((module) => ({ default: module.ProfilePage })));
const PolicyPage = lazy(() => import("./pages/PolicyPage").then((module) => ({ default: module.PolicyPage })));
const TrashPage = lazy(() => import("./pages/TrashPage").then((module) => ({ default: module.TrashPage })));

function EditorRoute(): ReactElement {
  const { pathname } = useLocation();
  return (
    <FocusLayout>
      <RouteContent key={pathname}><NoteEditorPage /></RouteContent>
    </FocusLayout>
  );
}

function AppRoutes(): ReactElement {
  const { state, retry, logout } = useAuth();
  const { pathname } = useLocation();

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
      <Route path="/terms" element={<AuthLayout><RouteContent key={pathname}><PolicyPage kind="terms" /></RouteContent></AuthLayout>} />
      <Route path="/privacy" element={<AuthLayout><RouteContent key={pathname}><PolicyPage kind="privacy" /></RouteContent></AuthLayout>} />
      <Route element={<RouteGuard guestOnly />}>
        <Route path="/login" element={<AuthLayout><RouteContent key={pathname}><AuthPage key="login" mode="login" /></RouteContent></AuthLayout>} />
        <Route path="/signup" element={<AuthLayout><RouteContent key={pathname}><AuthPage key="register" mode="register" /></RouteContent></AuthLayout>} />
      </Route>
      <Route element={<RouteGuard />}>
        <Route path="/" element={<Navigate to="/notes" replace />} />
        <Route path="/notes" element={state.user
          ? <AppShell user={state.user} onLogout={async (): Promise<void> => { await logout(); }}><RouteContent key={pathname}><NotesPage /></RouteContent></AppShell>
          : <Navigate to="/login" replace />} />
        <Route path="/dashboard" element={state.user
          ? <AppShell user={state.user} onLogout={async (): Promise<void> => { await logout(); }}><RouteContent key={pathname}><DashboardPage /></RouteContent></AppShell>
          : <Navigate to="/login" replace />} />
        <Route path="/notes/new" element={<EditorRoute />} />
        <Route path="/notes/edit/:id" element={<EditorRoute />} />
        <Route path="/notes/trash" element={state.user
          ? <AppShell user={state.user} onLogout={async (): Promise<void> => { await logout(); }}><RouteContent key={pathname}><TrashPage /></RouteContent></AppShell>
          : <Navigate to="/login" replace />} />
        <Route path="/notes/:id" element={<LegacyNoteRedirect />} />
        <Route path="/profile" element={state.user
          ? <AppShell user={state.user} onLogout={async (): Promise<void> => { await logout(); }}><RouteContent key={pathname}><ProfilePage /></RouteContent></AppShell>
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
