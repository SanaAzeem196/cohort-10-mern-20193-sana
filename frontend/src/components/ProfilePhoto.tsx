import { Camera } from "lucide-react";
import { useRef, useState } from "react";
import type { ChangeEvent, ReactElement } from "react";
import { useAuth } from "../context/AuthContext";
import { ProfileServiceError, removeAvatar, saveAvatar } from "../services/profileService";
import type { AuthUser } from "../types/auth";
import { AvatarImageError, resizeAvatar } from "../utils/avatarImage";
import { Avatar } from "./Avatar";

interface ProfilePhotoProps {
  user: AuthUser;
  notify: (message: string) => void;
}

export function ProfilePhoto({ user, notify }: ProfilePhotoProps): ReactElement {
  const { updateUser } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choose(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setPreview(null);
    setBusy(true);
    try {
      setPreview(await resizeAvatar(file));
    } catch (caught: unknown) {
      setError(caught instanceof AvatarImageError ? caught.message : "Could not read this image.");
    } finally {
      setBusy(false);
    }
  }

  async function save(): Promise<void> {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      updateUser(await saveAvatar(preview), "avatar");
      setPreview(null);
      notify("Photo saved");
    } catch (caught: unknown) {
      setError(caught instanceof ProfileServiceError ? caught.message : "Could not save your photo.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(): Promise<void> {
    setBusy(true);
    setError("");
    try {
      updateUser(await removeAvatar(), "avatar");
      setPreview(null);
      notify("Photo removed");
    } catch (caught: unknown) {
      setError(caught instanceof ProfileServiceError ? caught.message : "Could not remove your photo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="profile-photo">
      <div className="profile-photo__avatar">
        <Avatar name={user.name} src={preview ?? user.avatar} size="large" />
        <button type="button" className="profile-photo__choose" disabled={busy} onClick={(): void => inputRef.current?.click()}>
          <Camera size={14} aria-hidden="true" /> Change Photo
        </button>
        <input ref={inputRef} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp"
          aria-label="Choose profile photo" disabled={busy} onChange={(event): void => { void choose(event); }} />
      </div>
      {busy && <p role="status">Processing photo...</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="profile-photo__actions">
        {preview && <><button type="button" disabled={busy} onClick={(): void => { void save(); }}>Save photo</button>
          <button type="button" disabled={busy} onClick={(): void => { setPreview(null); setError(""); }}>Cancel photo</button></>}
        {user.avatar && <button type="button" disabled={busy} onClick={(): void => { void remove(); }}>Remove photo</button>}
      </div>
    </div>
  );
}
