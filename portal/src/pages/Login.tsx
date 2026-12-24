import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api.js";
import { useAuth } from "../auth.js";
import { Banner } from "../ui/banner.js";
import { Button } from "../ui/button.js";
import { BrandLogo } from "../ui/brand.js";
import { Field, TextInput } from "../ui/field.js";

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
          No account?{" "}
          <Link className="font-medium text-accent hover:text-accent-hover" to="/register">
            Register
          </Link>
        </>
      }
    >
      <Field label="Email" htmlFor="login-email">
        <TextInput
          id="login-email"
          required
          type="email"
          value={email}
          autoComplete="email"
          className="w-full"
          onChange={(event) => setEmail(event.target.value)}
        />
      </Field>
      <Field label="Password" htmlFor="login-password">
        <PasswordInput
          id="login-password"
          value={password}
          autoComplete="current-password"
          onChange={setPassword}
        />
      </Field>
      {error === "Verify your email before logging in" ? (
        <p className="mt-3 text-sm text-muted">
          <Link
            className="font-medium text-accent hover:text-accent-hover"
            to={`/check-email?email=${encodeURIComponent(email)}`}
          >
            Resend verification email
          </Link>
        </p>
      ) : null}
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
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <form
        className="w-full max-w-sm rounded-lg border border-line bg-surface p-6"
        onSubmit={onSubmit}
      >
        <BrandLogo className="h-9 w-auto" />
        <h1 className="mt-4 text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted">Background jobs for your applications.</p>
        <div className="mt-6 grid gap-4">{children}</div>
        {error ? (
          <div className="mt-4">
            <Banner>{error}</Banner>
          </div>
        ) : null}
        <Button type="submit" disabled={pending} className="mt-6 w-full">
          {pending ? "Please wait" : submitLabel}
        </Button>
        <p className="mt-4 text-sm text-muted">{footer}</p>
      </form>
    </div>
  );
}

export function PasswordInput({
  id,
  value,
  autoComplete,
  onChange,
}: {
  id: string;
  value: string;
  autoComplete: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <TextInput
        id={id}
        required
        type={visible ? "text" : "password"}
        value={value}
        autoComplete={autoComplete}
        minLength={autoComplete === "new-password" ? 8 : undefined}
          className="w-full pr-10"
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        type="button"
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
        aria-label={visible ? "Hide password" : "Show password"}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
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
