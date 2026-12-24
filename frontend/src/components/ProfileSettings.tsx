import { useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { ProfileServiceError, updateProfile } from "../services/profileService";
import type { AuthUser } from "../types/auth";

interface ProfileSettingsProps {
  user: AuthUser;
  notify: (message: string) => void;
}

export function ProfileSettings({ user, notify }: ProfileSettingsProps): ReactElement {
  const { updateUser } = useAuth();
  const { categories, categoriesLoading, categoriesError, refreshCategories } = useWorkspace();
  const [autosave, setAutosave] = useState(user.settings.autosave);
  const [category, setCategory] = useState(user.settings.defaultCategory ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const updated = await updateProfile({ settings: { autosave, defaultCategory: category || null } });
      updateUser(updated, "settings");
      notify("Settings saved");
    } catch (caught: unknown) {
      setError(caught instanceof ProfileServiceError ? caught.message : "Could not save settings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="profile-section" onSubmit={(event): void => { void submit(event); }}>
      <h2>Settings</h2>
      <label className="profile-settings__toggle"><input type="checkbox" checked={autosave} disabled={busy}
        onChange={(event): void => setAutosave(event.target.checked)} /> Autosave existing notes</label>
      <label className="profile-settings__category">Default category
        <select value={category} disabled={busy || categoriesLoading || Boolean(categoriesError)}
          onChange={(event): void => setCategory(event.target.value)}>
          <option value="">None</option>
          {category && !categories.some((item) => item._id === category) && <option value={category}>Unavailable category</option>}
          {categories.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
        </select>
      </label>
      {categoriesLoading && <p role="status">Loading categories...</p>}
      {categoriesError && <p className="error" role="alert">{categoriesError} <button type="button" onClick={refreshCategories}>Retry categories</button></p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button button--primary" type="submit" disabled={busy || categoriesLoading || Boolean(categoriesError)}>
        {busy ? "Saving..." : "Save settings"}
      </button>
    </form>
  );
}
