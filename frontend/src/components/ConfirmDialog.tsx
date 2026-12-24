import { RotateCcw, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open, title, message, confirmLabel, destructive = true, busy, error, onClose, onConfirm
}: ConfirmDialogProps): ReactElement | null {
  return (
    <Modal open={open} title={title} onClose={onClose} closeDisabled={busy} className="confirm-dialog"
      icon={<span className={`confirm-dialog__icon ${destructive ? "" : "confirm-dialog__icon--restore"}`}>
        {destructive ? <Trash2 size={26} aria-hidden="true" /> : <RotateCcw size={26} aria-hidden="true" />}
      </span>}
      footer={<>
        <button type="button" className="button button--secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className={`button ${destructive ? "confirm-dialog__danger" : "button--primary"}`}
          disabled={busy} onClick={onConfirm}>{busy ? "Please wait..." : confirmLabel}</button>
      </>}>
      <p>{message}</p>
      {error && <p className="error" role="alert">{error}</p>}
    </Modal>
  );
}
