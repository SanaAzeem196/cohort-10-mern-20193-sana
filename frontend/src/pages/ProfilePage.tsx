import { LockKeyhole, UserRound } from "lucide-react";
import { useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { Card } from "../components/Card";
import { ChangePassword } from "../components/ChangePassword";
import { NoteStats } from "../components/NoteStats";
import { ProfilePhoto } from "../components/ProfilePhoto";
import { ProfileSettings } from "../components/ProfileSettings";
import { TextField } from "../components/TextField";
import { Toast } from "../components/Toast";
import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { ProfileServiceError, updateProfile } from "../services/profileService";
import type { AuthUser } from "../types/auth";

function ProfileForm({ user, notify }: { user: AuthUser; notify: (message: string) => void }): ReactElement {
  const { updateUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [location, setLocation] = useState(user.location);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!name.trim()) { setError("Enter your full name."); return; }
    setError("");
    setBusy(true);
    try {
      const updated = await updateProfile({ name, phone, location });
      updateUser(updated, "profile");
      setName(updated.name); setPhone(updated.phone); setLocation(updated.location);
      notify("Profile saved");
    } catch (caught: unknown) {
      setError(caught instanceof ProfileServiceError ? caught.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="profile-form" onSubmit={(event): void => { void submit(event); }}>
      <TextField label="Full Name" value={name} maxLength={100} disabled={busy} required
        onChange={(event): void => setName(event.target.value)} />
      <TextField label="Email Address" value={user.email} type="email" readOnly leadingIcon={<LockKeyhole size={16} aria-hidden="true" />} />
      <TextField label="Phone Number" value={phone} maxLength={30} type="tel" disabled={busy}
        onChange={(event): void => setPhone(event.target.value)} />
      <TextField label="Location" value={location} maxLength={100} disabled={busy}
        onChange={(event): void => setLocation(event.target.value)} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="profile-form__actions">
        <button type="submit" className="button button--primary" disabled={busy}>{busy ? "Saving..." : "Save Changes"}</button>
        <button type="button" className="button button--secondary" disabled={busy} onClick={(): void => {
          setName(user.name); setPhone(user.phone); setLocation(user.location); setError("");
        }}>Cancel</button>
      </div>
    </form>
  );
}

export function ProfilePage(): ReactElement {
  const { state } = useAuth();
  const { notesRevision } = useWorkspace();
  const [notice, setNotice] = useState("");
  if (state.status !== "ready" || !state.user) throw new Error("Profile requires an authenticated user");
  const user = state.user;
  const joined = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(user.createdAt));
  return (
    <section className="profile-page">
      {notice && <Toast message={notice} onClose={(): void => setNotice("")} />}
      <header className="profile-page__header">
        <h1><UserRound size={23} aria-hidden="true" /> My Profile</h1>
        <p>Manage your personal details, preferences, and account settings</p>
      </header>
      <div className="profile-page__content">
        <Card className="profile-card" withLeafCorners={false}>
          <ProfilePhoto user={user} notify={setNotice} />
          <div className="profile-card__identity"><h2>{user.name}</h2><p>Joined {joined} · Member</p></div>
          <ProfileForm user={user} notify={setNotice} />
        </Card>
        <Card className="profile-details" withLeafCorners={false}>
          <NoteStats revision={notesRevision} />
          <ProfileSettings user={user} notify={setNotice} />
          <ChangePassword notify={setNotice} />
        </Card>
      </div>
    </section>
  );
}
