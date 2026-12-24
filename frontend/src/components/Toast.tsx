import type { ReactElement } from "react";
import { CheckCircle2, CircleAlert, X } from "lucide-react";

interface ToastProps {
  message: string;
  tone?: "success" | "error";
  onClose: () => void;
}

export function Toast({ message, tone = "success", onClose }: ToastProps): ReactElement {
  return (
    <div className={`toast toast--${tone}`} role={tone === "error" ? "alert" : "status"}>
      {tone === "success" ? <CheckCircle2 size={18} /> : <CircleAlert size={18} />}
      <span>{message}</span>
      <button type="button" aria-label="Dismiss notification" onClick={onClose}>
        <X size={16} />
      </button>
    </div>
  );
}
