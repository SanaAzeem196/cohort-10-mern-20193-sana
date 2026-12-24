import { useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { changePassword, ProfileServiceError } from "../services/profileService";
import { TextField } from "./TextField";

export function ChangePassword({ notify }: { notify: (message: string) => void }): ReactElement {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (next.length < 8 || new TextEncoder().encode(next).length > 72) {
      setError("New password must be at least 8 characters and at most 72 bytes.");
      return;
    }
    if (next !== confirm) { setError("New passwords do not match."); return; }
    setError("");
    setBusy(true);
    try {
      await changePassword(current, next);
      setCurrent(""); setNext(""); setConfirm("");
      notify("Password changed");
    } catch (caught: unknown) {
      setError(caught instanceof ProfileServiceError ? caught.message : "Could not change your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="profile-section" onSubmit={(event): void => { void submit(event); }}>
      <h2>Change password</h2>
      <TextField label="Current password" type="password" autoComplete="current-password" value={current} required disabled={busy}
        onChange={(event): void => setCurrent(event.target.value)} />
      <TextField label="New password" type="password" autoComplete="new-password" value={next} required disabled={busy}
        onChange={(event): void => setNext(event.target.value)} />
      <TextField label="Confirm new password" type="password" autoComplete="new-password" value={confirm} required disabled={busy}
        onChange={(event): void => setConfirm(event.target.value)} />
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="button button--primary" disabled={busy}>{busy ? "Changing..." : "Change password"}</button>
    </form>
  );
}
