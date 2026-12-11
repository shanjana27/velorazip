import type { InputHTMLAttributes, SelectHTMLAttributes } from "react";

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  id: string;
}

type TextInputProps = FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

export function TextInput({ label, hint, error, id, ...props }: TextInputProps) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="form-field">
      <label className="form-label" htmlFor={id}>{label}</label>
      <input
        className={`form-control${error ? " form-control--error" : ""}`}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy || undefined}
        {...props}
      />
      {hint && <span className="form-hint" id={`${id}-hint`}>{hint}</span>}
      {error && <span className="form-error" id={`${id}-error`}>{error}</span>}
    </div>
  );
}

type SelectInputProps = FieldProps & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> & {
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
};

export function SelectInput({
  label,
  hint,
  error,
  id,
  options,
  placeholder,
  ...props
}: SelectInputProps) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="form-field">
      <label className="form-label" htmlFor={id}>{label}</label>
      <select
        className={`form-control${error ? " form-control--error" : ""}`}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy || undefined}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option value={option.value} key={option.value}>{option.label}</option>
        ))}
      </select>
      {hint && <span className="form-hint" id={`${id}-hint`}>{hint}</span>}
      {error && <span className="form-error" id={`${id}-error`}>{error}</span>}
    </div>
  );
}
