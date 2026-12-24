import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export const controlClass =
  "h-9 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-faint disabled:bg-canvas disabled:text-muted";

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5 text-sm">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="font-medium text-ink">
          {label}
        </label>
      ) : (
        <span className="font-medium text-ink">{label}</span>
      )}
      {children}
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </div>
  );
}

export function TextInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${controlClass} ${className}`} {...props} />;
}

export function Select({
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${controlClass} ${className}`} {...props} />;
}

export function TextArea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`min-h-32 w-full rounded-md border border-line-strong bg-surface px-3 py-2 font-mono text-xs leading-5 text-ink placeholder:text-faint ${className}`}
      {...props}
    />
  );
}
