import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api.js";
import { useAuth } from "../auth.js";

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError("");
    setPending(true);

    login(email, password)
      .then(() => {
        navigate("/", { replace: true });
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not log in.");
      })
      .finally(() => {
        setPending(false);
      });
  }

  return (
    <AccountScreen
      title="Log in"
      error={error}
      onSubmit={onSubmit}
      pending={pending}
      submitLabel="Log in"
      footer={
        <>
          No account? <Link className="text-zinc-900 underline" to="/register">Register</Link>
        </>
      }
    >
      <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
      <Field
        label="Password"
        type="password"
        value={password}
        onChange={setPassword}
        autoComplete="current-password"
      />
    </AccountScreen>
  );
}

export function AccountScreen({
  title,
  error,
  onSubmit,
  pending,
  submitLabel,
  footer,
  children,
}: {
  title: string;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
  submitLabel: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <form
        className="w-full max-w-sm rounded-lg border border-zinc-200 bg-white p-6"
        onSubmit={onSubmit}
      >
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-zinc-500">QueueFlow</p>
        <div className="mt-6 grid gap-4">{children}</div>
        {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
        <button
          type="submit"
          disabled={pending}
          className="mt-6 w-full rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Please wait" : submitLabel}
        </button>
        <p className="mt-4 text-sm text-zinc-600">{footer}</p>
      </form>
    </div>
  );
}

export function Field({
  label,
  type,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  type: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword && visible ? "text" : type;

  return (
    <div className="grid gap-1 text-sm">
      <label htmlFor={id} className="text-zinc-700">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          required
          type={inputType}
          value={value}
          autoComplete={autoComplete}
          minLength={autoComplete === "new-password" ? 8 : undefined}
          className={`w-full rounded-md border border-zinc-300 px-3 py-2 text-zinc-900 ${isPassword ? "pr-10" : ""}`}
          onChange={(event) => onChange(event.target.value)}
        />
        {isPassword ? (
          <button
            type="button"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-zinc-900"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible((current) => !current)}
          >
            {visible ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3 3l18 18" />
      <path d="M10.6 6.1A10 10 0 0 1 12 6c6.5 0 10 6 10 6a18 18 0 0 1-3.2 4.1" />
      <path d="M6.7 6.7C4.1 8.3 2 12 2 12s3.5 7 10 7a10 10 0 0 0 4.4-1" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  );
}
