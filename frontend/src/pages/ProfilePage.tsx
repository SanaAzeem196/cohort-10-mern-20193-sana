import { useState } from "react";
import type { ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { AuthServiceError } from "../services/authService";

export function ProfilePage(): ReactElement {
  const { state, logout } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string>("");
  const [pending, setPending] = useState<boolean>(false);

  if (state.status !== "ready" || !state.user) {
    throw new Error("Profile requires an authenticated user");
  }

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

  return (
    <section className="card profile-page">
      <h1>User profile</h1>
      <dl>
        <dt>Name</dt>
        <dd>{state.user.name}</dd>
        <dt>Email</dt>
        <dd>{state.user.email}</dd>
      </dl>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="profile-actions">
        <button type="button" className="secondary-button" onClick={(): void => { navigate("/", { replace: true }); }}>
          Back to notes
        </button>
        <button type="button" onClick={(): void => { void handleLogout(); }} disabled={pending}>
          {pending ? "Signing out..." : "Sign out"}
        </button>
      </div>
    </section>
  );
}
