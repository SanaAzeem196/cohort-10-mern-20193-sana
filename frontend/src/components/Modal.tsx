import { useEffect, useRef } from "react";
import type { ReactElement, ReactNode } from "react";
import { X } from "lucide-react";

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

interface ModalProps {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  icon?: ReactNode;
  className?: string;
  closeDisabled?: boolean;
}

export function Modal({ open, title, children, onClose, footer, icon, className = "", closeDisabled = false }: ModalProps): ReactElement | null {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = (): void => { if (!closeDisabled) { onClose(); } };

  useEffect((): (() => void) | undefined => {
    if (!open) {
      return;
    }
    const previous = document.activeElement;
    const firstControl = dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    (firstControl ?? dialogRef.current)?.focus();
    function handleKey(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
      if (event.key !== "Tab" || !dialogRef.current) {
        return;
      }
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable.item(0);
      const last = focusable.item(focusable.length - 1);
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", handleKey);
    return (): void => {
      document.removeEventListener("keydown", handleKey);
      if (previous instanceof HTMLElement) {
        previous.focus();
      }
    };
  }, [open]);

  useEffect((): void => {
    const dialog = dialogRef.current;
    if (!open || !closeDisabled || !dialog) {
      return;
    }
    const active = document.activeElement;
    if (!dialog.contains(active) || (active instanceof HTMLElement && active.matches(":disabled"))) {
      const next = dialog.querySelector<HTMLElement>(FOCUSABLE);
      (next ?? dialog).focus();
    }
  }, [open, closeDisabled]);

  if (!open) {
    return null;
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event): void => {
      if (event.target === event.currentTarget) {
        onCloseRef.current();
      }
    }}>
      <div ref={dialogRef} className={`modal ${className}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <button type="button" className="modal__close" aria-label="Close" disabled={closeDisabled} onClick={(): void => onCloseRef.current()}>
          <X size={18} />
        </button>
        {icon}
        <h2>{title}</h2>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </div>
    </div>
  );
}
