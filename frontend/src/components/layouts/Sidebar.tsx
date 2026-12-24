import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import { FileText, LogOut, Menu, Plus, UserRound, X } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import type { AuthUser } from "../../types/auth";
import { APP_NAME, APP_TAGLINE } from "../../constants";
import { Avatar } from "../Avatar";
import { LaurelLogo } from "../LaurelLogo";
import { LeafSprig } from "../LeafSprig";
import { AuthServiceError } from "../../services/authService";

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
  const navigate = useNavigate();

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
            navigate("/notes/new");
          }}>
            <Plus size={18} />
            New Note
          </button>
        </div>

        <nav className="sidebar__nav">
          <section>
            <h2>My workspace</h2>
            <NavLink to="/notes" end onClick={closeDrawer}>
              <FileText size={18} />
              My Notes
            </NavLink>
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
          <Avatar name={user.name} size="small" />
          <span>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </span>
        </div>
      </aside>
    </>
  );
}
