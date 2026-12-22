import { useState } from "react";
import type { ReactElement } from "react";
import { useAuth } from "../context/AuthContext";
import { AuthServiceError } from "../services/authService";

export function DashboardPage(): ReactElement {
  const { state, logout } = useAuth();
  const [error, setError] = useState<string>("");
  const [pending, setPending] = useState<boolean>(false);

  async function handleLogout(): Promise<void> {
    setError("");
    setPending(true);
    try {
      await logout();
    } catch (caught: unknown) {
      setError(caught instanceof AuthServiceError ? caught.message : "Could not sign out. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (state.status !== "ready" || !state.user) {
    throw new Error("Dashboard requires an authenticated user");
  }

  return (
    <section className="card">
      <h1>Welcome, {state.user.name}</h1>
      <p>Your notes dashboard is coming soon.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" onClick={handleLogout} disabled={pending}>
        {pending ? "Signing out..." : "Sign out"}
      </button>
    </section>
  );
}
