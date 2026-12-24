import { useId } from "react";
import type { InputHTMLAttributes, ReactNode, ReactElement } from "react";

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
}

export function Checkbox({ label, id, ...props }: CheckboxProps): ReactElement {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <label className="checkbox" htmlFor={inputId}>
      <input id={inputId} type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  );
}
