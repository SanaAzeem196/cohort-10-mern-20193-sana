import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import { FileText, Home, LogOut, Menu, Pin, Plus, Tag, Trash2, UserRound, X } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import type { AuthUser } from "../../types/auth";
import { APP_NAME, APP_TAGLINE } from "../../constants";
import { Avatar } from "../Avatar";
import { LaurelLogo } from "../LaurelLogo";
import { LeafSprig } from "../LeafSprig";
import { AuthServiceError } from "../../services/authService";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useSafeNavigate } from "../../hooks/useSafeNavigate";
import { Toast } from "../Toast";

interface SidebarProps {
  user: AuthUser;
  onLogout: () => Promise<void>;
}

export function Sidebar({ user, onLogout }: SidebarProps): ReactElement {
  const [open, setOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { navigateSafely, navigationError, clearNavigationError } = useSafeNavigate();
  const location = useLocation();
  const { tags, tagsLoading, tagsError, refreshTags } = useWorkspace();
  const pinned = location.pathname === "/notes" && new URLSearchParams(location.search).get("pinned") === "true";

  useEffect((): (() => void) | undefined => {
    if (!open) {
      return;
    }
    closeRef.current?.focus();
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return (): void => {
      document.removeEventListener("keydown", handleKeyDown);
      menuRef.current?.focus();
    };
  }, [open]);

  function closeDrawer(): void {
    setOpen(false);
  }

  async function handleLogout(): Promise<void> {
    setLogoutError("");
    setLoggingOut(true);
    try {
      await onLogout();
      closeDrawer();
    } catch (error: unknown) {
      setLogoutError(error instanceof AuthServiceError ? error.message : "Could not sign out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <>
      {navigationError && <Toast tone="error" message={navigationError} onClose={clearNavigationError} />}
      <button
        ref={menuRef}
        type="button"
        className="app-shell__menu"
        aria-label="Open navigation"
        aria-expanded={open}
        aria-controls="app-navigation"
        onClick={(): void => setOpen(true)}
      >
        <Menu size={20} />
      </button>
      {open && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={closeDrawer}
        />
      )}
      <aside id="app-navigation" className={`sidebar ${open ? "sidebar--open" : ""}`} aria-label="Primary navigation">
        <button ref={closeRef} type="button" className="sidebar__close" aria-label="Close navigation" onClick={closeDrawer}>
          <X size={20} />
        </button>
        <div className="sidebar__header">
          <div className="sidebar__brand">
            <LaurelLogo compact />
            <span>
              <strong>{APP_NAME}</strong>
              <small>{APP_TAGLINE}</small>
            </span>
          </div>
          <button type="button" className="sidebar__new-note" onClick={(): void => {
            closeDrawer();
            void navigateSafely("/notes/new");
          }}>
            <Plus size={18} />
            New Note
          </button>
        </div>

        <nav className="sidebar__nav">
          <section>
            <h2>My workspace</h2>
            <NavLink to="/dashboard" onClick={closeDrawer}>
              <Home size={18} />
              Dashboard
            </NavLink>
            <NavLink to="/notes" end className={({ isActive }): string => pinned ? "sidebar__inactive" : isActive ? "active" : ""} onClick={closeDrawer}
              aria-current={pinned ? false : "page"}>
              <FileText size={18} />
              My Notes
            </NavLink>
            <a href="/notes?pinned=true" className={pinned ? "active" : ""} aria-current={pinned ? "page" : undefined}
              onClick={(event): void => { event.preventDefault(); closeDrawer(); void navigateSafely("/notes?pinned=true"); }}>
              <Pin size={18} /> Pinned Notes
            </a>
          </section>
          <section>
            <h2>Tags &amp; tools</h2>
            <details className="sidebar__tags">
              <summary><Tag size={18} /> <span>Tags {tags.length > 0 && `(${tags.slice(0, 3).map((tag) => `#${tag.tag}`).join(", ")})`}</span></summary>
              {tagsLoading && <p role="status">Loading tags...</p>}
              {tagsError && <p className="error" role="alert">{tagsError} <button type="button" onClick={refreshTags}>Retry</button></p>}
              {!tagsLoading && !tagsError && tags.length === 0 && <p>No tags yet.</p>}
              {tags.map((tag) => (
                <button key={tag.tag} type="button" onClick={(): void => {
                  closeDrawer();
                  void navigateSafely(`/notes?tag=${encodeURIComponent(tag.tag)}`);
                }}>#{tag.tag} ({tag.count})</button>
              ))}
            </details>
            <NavLink to="/notes/trash" onClick={closeDrawer}><Trash2 size={18} /> Trash</NavLink>
          </section>
          <section>
            <h2>My account</h2>
            <NavLink to="/profile" onClick={closeDrawer}>
              <UserRound size={18} />
              Profile
            </NavLink>
            <button type="button" disabled={loggingOut} onClick={(): void => { void handleLogout(); }}>
              <LogOut size={18} />
              Log Out
            </button>
            {logoutError && <p className="error" role="alert">{logoutError}</p>}
          </section>
        </nav>

        <LeafSprig className="sidebar__leaf" />
        <div className="sidebar__user">
          <Avatar name={user.name} src={user.avatar} size="small" />
          <span>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </span>
        </div>
      </aside>
    </>
  );
}
