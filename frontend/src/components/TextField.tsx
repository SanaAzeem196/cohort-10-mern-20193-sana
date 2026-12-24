import { forwardRef, useId, useState } from "react";
import type { InputHTMLAttributes, ReactElement } from "react";
import { Eye, EyeOff } from "lucide-react";
import { LeafSprig } from "./LeafSprig";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label: string;
  leadingIcon?: ReactElement;
  error?: string | undefined;
  hint?: string | undefined;
  decorated?: boolean;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField({
  label,
  leadingIcon,
  error,
  hint,
  decorated = false,
  type = "text",
  id,
  ...props
}, ref) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  const resolvedType = type === "password" && visible ? "text" : type;

  return (
    <div className="text-field">
      <label htmlFor={inputId}>{label}</label>
      <div className="text-field__control">
        {decorated && (
          <>
            <LeafSprig className="text-field__leaf text-field__leaf--start" />
            <LeafSprig className="text-field__leaf text-field__leaf--end" rotated={180} />
          </>
        )}
        {leadingIcon && <span className="text-field__leading">{leadingIcon}</span>}
        <input
          ref={ref}
          id={inputId}
          type={resolvedType}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          {...props}
        />
        {type === "password" && (
          <button
            type="button"
            className="text-field__toggle"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={(): void => setVisible((current): boolean => !current)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {hint && !error && <small id={`${inputId}-hint`}>{hint}</small>}
      {error && <small id={`${inputId}-error`} className="field-error" role="alert">{error}</small>}
    </div>
  );
});
