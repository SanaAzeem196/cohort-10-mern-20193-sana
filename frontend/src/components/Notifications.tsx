import { Bell } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactElement } from "react";
import { useWorkspace } from "../context/WorkspaceContext";
import { listNotifications, NoteServiceError, restoreNote } from "../services/noteService";
import type { Notifications as NotificationData } from "../services/noteService";

export function Notifications(): ReactElement {
  const { trashRevision, refreshTrash, refreshNotes, refreshTags } = useWorkspace();
  const [data, setData] = useState<NotificationData>({ notifications: [], count: 0 });
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [revision, setRevision] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(false);
  const panelId = useId();
  const statusId = useId();

  useEffect((): (() => void) => {
    mountedRef.current = true;
    return (): void => { mountedRef.current = false; };
  }, []);

  useEffect((): (() => void) => {
    let active = true;
    setLoading(true);
    setLoadError("");
    listNotifications().then(
      (result): void => { if (active) { setData(result); setLoading(false); } },
      (error: unknown): void => {
        if (active) {
          setLoadError(error instanceof NoteServiceError ? error.message : "Could not load notifications. Please try again.");
          setLoading(false);
        }
      }
    );
    return (): void => { active = false; };
  }, [trashRevision, revision]);

  useEffect((): (() => void) | undefined => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return (): void => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  async function restore(id: string): Promise<void> {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(id);
    setActionError("");
    setNotice("");
    try {
      await restoreNote(id);
      if (mountedRef.current) {
        panelRef.current?.focus();
        setNotice("Note restored");
        refreshTrash();
        refreshNotes();
        refreshTags();
      }
    } catch (error: unknown) {
      if (mountedRef.current) {
        setActionError(error instanceof NoteServiceError ? error.message : "Could not restore the note. Please try again.");
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy("");
    }
  }

  return (
    <div className="notifications" ref={containerRef}>
      <button ref={buttonRef} type="button" className="notifications__trigger" aria-label="Notifications"
        aria-expanded={open} aria-controls={panelId} aria-describedby={statusId}
        onClick={(): void => {
          if (!open) {
            setActionError("");
            setNotice("");
            setRevision((value) => value + 1);
          }
          setOpen(!open);
        }}>
        <Bell size={20} aria-hidden="true" />
        {loadError ? <span className="notifications__error-indicator" aria-hidden="true">!</span>
          : data.count > 0 && <span className="notifications__dot" aria-hidden="true" />}
      </button>
      <span className="visually-hidden" id={statusId}>
        {loadError ? "Notifications unavailable" : `${data.count} ${data.count === 1 ? "notification" : "notifications"}`}
      </span>
      {open && <section ref={panelRef} id={panelId} className="notifications__panel" aria-label="Notifications"
        aria-busy={loading} tabIndex={-1}>
        <h2>Notifications</h2>
        {notice && <p role="status">{notice}</p>}
        {loading ? <p role="status">Loading notifications...</p> : loadError ? (
          <div><p className="error" role="alert">{loadError}</p>
            <button type="button" className="notifications__retry" onClick={(): void => setRevision((value) => value + 1)}>Retry</button></div>
        ) : data.notifications.length === 0 ? <p>You're all caught up</p> : (
          <>
            {actionError && <p className="error" role="alert">{actionError}{" "}
              <button type="button" className="notifications__retry" onClick={(): void => {
                setActionError("");
                setRevision((value) => value + 1);
              }}>Refresh notifications</button></p>}
            <ul className="notifications__list">
              {data.notifications.map((item) => <li key={item.id}>
                <div><strong>{item.title}</strong>
                  <span>{item.daysRemaining} {item.daysRemaining === 1 ? "day" : "days"} left</span></div>
                <button type="button" className="notifications__restore" disabled={Boolean(busy)}
                  aria-label={`Restore ${item.title}`}
                  onClick={(): void => { void restore(item.id); }}>{busy === item.id ? "Restoring..." : "Restore"}</button>
              </li>)}
            </ul>
          </>
        )}
      </section>}
    </div>
  );
}
