import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { getProfileStats, ProfileServiceError } from "../services/profileService";
import type { ProfileStats } from "../services/profileService";

interface NoteStatsProps {
  compact?: boolean;
  revision?: number;
}

export function NoteStats({ compact = false, revision = 0 }: NoteStatsProps): ReactElement {
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect((): (() => void) => {
    let active = true;
    setLoading(true);
    setError("");
    getProfileStats().then(
      (data): void => { if (active) { setStats(data); setLoading(false); } },
      (caught: unknown): void => {
        if (active) {
          setError(caught instanceof ProfileServiceError ? caught.message : "Could not load note statistics.");
          setLoading(false);
        }
      }
    );
    return (): void => { active = false; };
  }, [attempt, revision]);

  return (
    <section className={compact ? "note-stats note-stats--compact" : "note-stats"} aria-label="Note statistics">
      {!compact && <h2>Note statistics</h2>}
      {loading ? <p role="status">Loading statistics...</p> : error ? (
        <p className="error" role="alert">{error} <button type="button" onClick={(): void => setAttempt((value) => value + 1)}>Retry</button></p>
      ) : stats && <div className="note-stats__items">
        <span><strong>{stats.totalNotes}</strong> Total notes</span>
        <span><strong>{stats.pinnedNotes}</strong> Pinned</span>
        {!compact && <span><strong>{stats.categories}</strong> Categories</span>}
        {!compact && <span><strong>{stats.tags}</strong> Tags</span>}
        <span><strong>{stats.trashNotes}</strong> In Trash</span>
      </div>}
    </section>
  );
}
