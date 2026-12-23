import type { ReactElement } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { RouteGuard } from "./components/RouteGuard";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { NoteEditorPage } from "./pages/NoteEditorPage";
import { ProfilePage } from "./pages/ProfilePage";

function AppRoutes(): ReactElement {
  const { state, retry } = useAuth();

  if (state.status === "loading") {
    return <p role="status">Checking your session...</p>;
  }
  if (state.status === "error") {
    return (
      <section className="card">
        <p className="error" role="alert">{state.message}</p>
        <button type="button" onClick={retry}>Try again</button>
      </section>
    );
  }

  return (
    <Routes>
      <Route element={<RouteGuard guestOnly />}>
        <Route path="/login" element={<AuthPage key="login" mode="login" />} />
        <Route path="/signup" element={<AuthPage key="register" mode="register" />} />
      </Route>
      <Route element={<RouteGuard />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/notes/new" element={<NoteEditorPage />} />
        <Route path="/notes/:id" element={<NoteEditorPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App(): ReactElement {
  return (
    <BrowserRouter>
      <AuthProvider>
        <header className="site-header">Notes App</header>
        <main><AppRoutes /></main>
      </AuthProvider>
    </BrowserRouter>
  );
}
